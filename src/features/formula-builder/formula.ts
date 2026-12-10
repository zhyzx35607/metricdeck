export interface FormulaMetric {
  id: string
  label: string
  value: number | null
  sparkline: Array<number | null>
  timeline?: Array<{ date: string; value: number | null }>
  unit: string
}

export interface FormulaValueDetail {
  label: string
  value: number | null
}

export interface FormulaEvaluation {
  value: number | null
  sparkline: Array<number | null>
  dates: string[]
  previousValue: number | null
  deltaPercent: number | null
  numerator: FormulaValueDetail | null
  denominator: FormulaValueDetail | null
  dependencies: string[]
  error: string | null
}

type Expression =
  | { kind: 'number'; value: number }
  | { kind: 'metric'; id: string }
  | { kind: 'unary'; operator: '+' | '-'; operand: Expression }
  | { kind: 'binary'; operator: '+' | '-' | '*' | '/'; left: Expression; right: Expression }
  | { kind: 'percent'; numerator: Expression; denominator: Expression }

type Token =
  | { kind: 'number'; value: number }
  | { kind: 'metric'; id: string }
  | { kind: 'operator'; value: '+' | '-' | '*' | '/' | '(' | ')' | ',' }
  | { kind: 'identifier'; value: string }

class FormulaSyntaxError extends Error {}

export function evaluateFormula(expression: string, metrics: FormulaMetric[]): FormulaEvaluation {
  const dependencies = new Set<string>()
  const metricById = new Map(metrics.map(metric => [metric.id, metric]))

  try {
    const parser = new FormulaParser(expression)
    const tree = parser.parse()
    collectDependencies(tree, dependencies)

    const value = evaluate(tree, id => {
      const metric = metricById.get(id)
      if (!metric) throw new FormulaSyntaxError(`未知指标 {${id}}。`)
      return metric.value
    })
    const hasDatedTimeline = [...dependencies].some(id => (metricById.get(id)?.timeline?.length ?? 0) > 0)
    const dates = hasDatedTimeline
      ? [...new Set([...dependencies].flatMap(id => metricById.get(id)?.timeline?.map(point => point.date) ?? []))].sort()
      : []
    const sparkline = hasDatedTimeline
      ? evaluateDatedTimeline(tree, dates, metricById)
      : evaluateIndexedTimeline(tree, dependencies, metricById)
    const previousValue = sparkline.length > 1 ? sparkline[sparkline.length - 2] ?? null : null
    const deltaPercent = value !== null && previousValue !== null && previousValue !== 0
      ? ((value - previousValue) / Math.abs(previousValue)) * 100
      : null
    const ratio = getRatio(tree)

    return {
      value,
      sparkline,
      dates,
      previousValue,
      deltaPercent: Number.isFinite(deltaPercent) ? deltaPercent : null,
      numerator: ratio ? valueDetail(ratio.numerator, metricById) : null,
      denominator: ratio ? valueDetail(ratio.denominator, metricById) : null,
      dependencies: [...dependencies],
      error: null
    }
  } catch (error) {
    return {
      value: null,
      sparkline: [],
      dates: [],
      previousValue: null,
      deltaPercent: null,
      numerator: null,
      denominator: null,
      dependencies: [...dependencies],
      error: error instanceof Error ? error.message : '公式无效。'
    }
  }
}

function evaluateDatedTimeline(
  expression: Expression,
  dates: string[],
  metrics: Map<string, FormulaMetric>
): Array<number | null> {
  const valuesByMetric = new Map<string, Map<string, number | null>>()
  for (const metric of metrics.values()) {
    if (metric.timeline) valuesByMetric.set(metric.id, new Map(metric.timeline.map(point => [point.date, point.value])))
  }

  return dates.map(date => evaluate(expression, id => valuesByMetric.get(id)?.get(date) ?? null))
}

function evaluateIndexedTimeline(
  expression: Expression,
  dependencies: Set<string>,
  metrics: Map<string, FormulaMetric>
): Array<number | null> {
  const timelineLength = Math.max(0, ...[...dependencies].map(id => metrics.get(id)?.sparkline.length ?? 0))
  return Array.from({ length: timelineLength }, (_, index) => evaluate(expression, id => {
    const metric = metrics.get(id)
    if (!metric) throw new FormulaSyntaxError(`未知指标 {${id}}。`)
    return metric.sparkline[index] ?? null
  }))
}

class FormulaParser {
  private readonly tokens: Token[]
  private position = 0

  constructor(source: string) {
    this.tokens = tokenize(source)
  }

  parse(): Expression {
    if (this.tokens.length === 0) throw new FormulaSyntaxError('请输入公式。')
    const expression = this.parseAddition()
    if (this.position < this.tokens.length) throw new FormulaSyntaxError('公式后存在无法识别的内容。')
    return expression
  }

  private parseAddition(): Expression {
    let expression = this.parseMultiplication()
    while (this.takeOperator('+') || this.takeOperator('-')) {
      const operator = this.previousOperator()
      expression = { kind: 'binary', operator, left: expression, right: this.parseMultiplication() }
    }
    return expression
  }

  private parseMultiplication(): Expression {
    let expression = this.parseUnary()
    while (this.takeOperator('*') || this.takeOperator('/')) {
      const operator = this.previousOperator()
      expression = { kind: 'binary', operator, left: expression, right: this.parseUnary() }
    }
    return expression
  }

  private parseUnary(): Expression {
    if (this.takeOperator('+')) return { kind: 'unary', operator: '+', operand: this.parseUnary() }
    if (this.takeOperator('-')) return { kind: 'unary', operator: '-', operand: this.parseUnary() }
    return this.parsePrimary()
  }

  private parsePrimary(): Expression {
    const token = this.tokens[this.position]
    if (!token) throw new FormulaSyntaxError('请输入指标、数字或带括号的表达式。')

    if (token.kind === 'number') {
      this.position += 1
      return { kind: 'number', value: token.value }
    }
    if (token.kind === 'metric') {
      this.position += 1
      return { kind: 'metric', id: token.id }
    }
    if (token.kind === 'identifier' && token.value.toLowerCase() === 'percent') {
      this.position += 1
      this.expectOperator('(')
      const numerator = this.parseAddition()
      this.expectOperator(',')
      const denominator = this.parseAddition()
      this.expectOperator(')')
      return { kind: 'percent', numerator, denominator }
    }
    if (token.kind === 'operator' && token.value === '(') {
      this.position += 1
      const expression = this.parseAddition()
      this.expectOperator(')')
      return expression
    }
    throw new FormulaSyntaxError('请输入指标、数字或带括号的表达式。')
  }

  private takeOperator(value: '+' | '-' | '*' | '/'): boolean {
    const token = this.tokens[this.position]
    if (token?.kind !== 'operator' || token.value !== value) return false
    this.position += 1
    return true
  }

  private previousOperator(): '+' | '-' | '*' | '/' {
    const token = this.tokens[this.position - 1]
    if (token?.kind !== 'operator' || !['+', '-', '*', '/'].includes(token.value)) {
      throw new FormulaSyntaxError('运算符无效。')
    }
    return token.value as '+' | '-' | '*' | '/'
  }

  private expectOperator(value: '(' | ')' | ','): void {
    const token = this.tokens[this.position]
    if (token?.kind !== 'operator' || token.value !== value) {
      throw new FormulaSyntaxError(value === ')' ? '请补上右括号。' : `缺少符号“${value}”。`)
    }
    this.position += 1
  }
}

function tokenize(source: string): Token[] {
  const tokens: Token[] = []
  let index = 0

  while (index < source.length) {
    const character = source[index]!
    if (/\s/.test(character)) {
      index += 1
      continue
    }
    if (character === '{') {
      const end = source.indexOf('}', index + 1)
      if (end < 0) throw new FormulaSyntaxError('请用“}”结束指标引用。')
      const id = source.slice(index + 1, end).trim()
      if (!id) throw new FormulaSyntaxError('指标引用不能为空。')
      tokens.push({ kind: 'metric', id })
      index = end + 1
      continue
    }
    if (/[0-9.]/.test(character)) {
      const match = source.slice(index).match(/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/)
      if (!match) throw new FormulaSyntaxError('公式中的数字无效。')
      const value = Number(match[0])
      if (!Number.isFinite(value)) throw new FormulaSyntaxError('公式中的数字必须是有限值。')
      tokens.push({ kind: 'number', value })
      index += match[0].length
      continue
    }
    if (/[A-Za-z_]/.test(character)) {
      const match = source.slice(index).match(/^[A-Za-z_][A-Za-z0-9_]*/)
      if (!match) throw new FormulaSyntaxError('公式函数无效。')
      tokens.push({ kind: 'identifier', value: match[0] })
      index += match[0].length
      continue
    }
    if ('+-*/(),'.includes(character)) {
      tokens.push({ kind: 'operator', value: character as '+' | '-' | '*' | '/' | '(' | ')' | ',' })
      index += 1
      continue
    }
    throw new FormulaSyntaxError(`不支持字符“${character}”。`)
  }

  return tokens
}

function evaluate(expression: Expression, metricValue: (id: string) => number | null | undefined): number | null {
  if (expression.kind === 'number') return expression.value
  if (expression.kind === 'metric') {
    const value = metricValue(expression.id)
    return typeof value === 'number' && Number.isFinite(value) ? value : null
  }
  if (expression.kind === 'unary') {
    const operand = evaluate(expression.operand, metricValue)
    return operand === null ? null : finite(expression.operator === '-' ? -operand : operand)
  }
  if (expression.kind === 'percent') {
    const numerator = evaluate(expression.numerator, metricValue)
    const denominator = evaluate(expression.denominator, metricValue)
    return numerator === null || denominator === null || denominator === 0
      ? null
      : finite(numerator / denominator)
  }

  const left = evaluate(expression.left, metricValue)
  const right = evaluate(expression.right, metricValue)
  if (left === null || right === null || (expression.operator === '/' && right === 0)) return null
  if (expression.operator === '+') return finite(left + right)
  if (expression.operator === '-') return finite(left - right)
  if (expression.operator === '*') return finite(left * right)
  return finite(left / right)
}

function collectDependencies(expression: Expression, dependencies: Set<string>): void {
  if (expression.kind === 'metric') dependencies.add(expression.id)
  else if (expression.kind === 'unary') collectDependencies(expression.operand, dependencies)
  else if (expression.kind === 'binary') {
    collectDependencies(expression.left, dependencies)
    collectDependencies(expression.right, dependencies)
  } else if (expression.kind === 'percent') {
    collectDependencies(expression.numerator, dependencies)
    collectDependencies(expression.denominator, dependencies)
  }
}

function getRatio(expression: Expression): { numerator: Expression; denominator: Expression } | null {
  if (expression.kind === 'binary' && expression.operator === '/') {
    return { numerator: expression.left, denominator: expression.right }
  }
  if (expression.kind === 'percent') return { numerator: expression.numerator, denominator: expression.denominator }
  return null
}

function valueDetail(expression: Expression, metrics: Map<string, FormulaMetric>): FormulaValueDetail {
  const label = expression.kind === 'metric'
    ? metrics.get(expression.id)?.label ?? `{${expression.id}}`
    : renderExpression(expression, metrics)
  return {
    label,
    value: evaluate(expression, id => metrics.get(id)?.value)
  }
}

function renderExpression(expression: Expression, metrics: Map<string, FormulaMetric>): string {
  if (expression.kind === 'number') return String(expression.value)
  if (expression.kind === 'metric') return metrics.get(expression.id)?.label ?? `{${expression.id}}`
  if (expression.kind === 'unary') return `${expression.operator}${renderExpression(expression.operand, metrics)}`
  if (expression.kind === 'percent') {
    return `percent(${renderExpression(expression.numerator, metrics)}, ${renderExpression(expression.denominator, metrics)})`
  }
  return `(${renderExpression(expression.left, metrics)} ${expression.operator} ${renderExpression(expression.right, metrics)})`
}

function finite(value: number): number | null {
  return Number.isFinite(value) ? value : null
}
