export type MetricThresholdType = 'numeric' | 'percentage-change' | 'missing-data'
export type MetricThresholdDirection = 'above' | 'below'
export type MetricAlertStatus = 'healthy' | 'warning' | 'critical'

export interface MetricThresholdRule {
  metricId: string
  type: MetricThresholdType
  direction?: MetricThresholdDirection
  lowerBound?: number
  upperBound?: number
  warning?: number
  critical?: number
  warningAfterMissing?: number
  criticalAfterMissing?: number
}

export interface MetricThresholdResult {
  status: MetricAlertStatus
  reason: string
}

export interface MetricThresholdContext {
  deltaPercent?: number
  missingCount?: number
  unit?: string
}

function numberText(value: number): string {
  return Number(value.toFixed(2)).toLocaleString('zh-CN')
}

function alertResult(status: MetricAlertStatus, reason: string): MetricThresholdResult {
  return { status, reason }
}

export function evaluateMetricThreshold(
  rule: MetricThresholdRule,
  value: number | null | undefined,
  context: MetricThresholdContext = {}
): MetricThresholdResult {
  if (rule.type === 'missing-data') {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return alertResult('healthy', '指标数据正常。')
    }

    const missingCount = Math.max(1, context.missingCount ?? 1)
    const warningAfter = rule.warningAfterMissing ?? 1
    const criticalAfter = rule.criticalAfterMissing ?? 3
    if (missingCount >= criticalAfter) {
      return alertResult('critical', `连续 ${missingCount} 次未收到数据（达到 ${criticalAfter} 次触发严重告警）。`)
    }
    if (missingCount >= warningAfter) {
      return alertResult('warning', `连续 ${missingCount} 次未收到数据（达到 ${warningAfter} 次触发预警）。`)
    }
    return alertResult('healthy', `连续 ${missingCount} 次未收到数据；达到 ${warningAfter} 次触发预警。`)
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return alertResult('warning', '当前没有可用于判断此阈值的数值。')
  }

  const direction = rule.direction ?? 'above'
  const comparator = direction === 'above' ? '达到或超过' : '低于或等于'
  const isBreached = (observed: number, threshold: number) =>
    direction === 'above' ? observed >= threshold : observed <= threshold

  if (rule.type === 'percentage-change') {
    const delta = context.deltaPercent
    if (typeof delta !== 'number' || !Number.isFinite(delta)) {
      return alertResult('warning', '当前没有可用于判断此阈值的变化百分比。')
    }

    const observed = direction === 'above' ? delta : Math.abs(Math.min(0, delta))
    const changeLabel = direction === 'above' ? '上升' : '下降'
    if (rule.critical !== undefined && observed >= rule.critical) {
      return alertResult('critical', `${changeLabel} ${numberText(observed)}% 已达到严重阈值 ${numberText(rule.critical)}%。`)
    }
    if (rule.warning !== undefined && observed >= rule.warning) {
      return alertResult('warning', `${changeLabel} ${numberText(observed)}% 已达到预警阈值 ${numberText(rule.warning)}%。`)
    }
    const label = direction === 'above' ? '上升' : '下降'
    return alertResult('healthy', `变化 ${numberText(Math.abs(delta))}% 在已配置的${label}阈值范围内。`)
  }

  const unit = context.unit ? `${context.unit === '%' ? '' : ' '}${context.unit}` : ''
  const observed = `${numberText(value)}${unit}`
  if (rule.lowerBound !== undefined || rule.upperBound !== undefined) {
    if (rule.lowerBound !== undefined && value < rule.lowerBound) {
      return alertResult('warning', `当前值 ${observed} 低于下限 ${numberText(rule.lowerBound)}${unit}。`)
    }
    if (rule.upperBound !== undefined && value > rule.upperBound) {
      return alertResult('warning', `当前值 ${observed} 高于上限 ${numberText(rule.upperBound)}${unit}。`)
    }
    return alertResult('healthy', `${observed}在已配置的上下限范围内。`)
  }

  if (rule.critical !== undefined && isBreached(value, rule.critical)) {
    return alertResult('critical', `${observed}已${comparator}严重阈值 ${numberText(rule.critical)}${unit}。`)
  }
  if (rule.warning !== undefined && isBreached(value, rule.warning)) {
    return alertResult('warning', `${observed}已${comparator}预警阈值 ${numberText(rule.warning)}${unit}。`)
  }
  return alertResult('healthy', `${observed}在已配置的阈值范围内。`)
}

export interface MetricThresholdObservation {
  date: string
  value: number | null | undefined
}

export interface MetricThresholdBreach extends MetricThresholdObservation, MetricThresholdResult {
  value: number
  metricId: string
  index: number
}

export function findMetricThresholdBreaches(
  rule: MetricThresholdRule | undefined,
  observations: MetricThresholdObservation[],
  context: Pick<MetricThresholdContext, 'unit'> = {}
): MetricThresholdBreach[] {
  if (!rule || rule.type !== 'numeric') return []

  return observations.flatMap((observation, index) => {
    if (typeof observation.value !== 'number' || !Number.isFinite(observation.value)) return []
    const result = evaluateMetricThreshold(rule, observation.value, context)
    return result.status === 'healthy' ? [] : [{
      ...observation,
      value: observation.value,
      metricId: rule.metricId,
      index,
      ...result
    }]
  })
}
