import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { numericValue, parseCsv } from '../../src/features/csv-scorecards/data'
import { compareMetricPeriods, type MetricPeriodComparison, type MetricPeriodRange } from '../../src/features/period-comparison/metric-comparison'

export type PeriodCompareAggregation = 'sum' | 'count' | 'average'

export interface PeriodCompareExpected {
  currentValue: number | null
  previousValue: number | null
  difference: number | null
  percentChange: number | null
  unavailableReason: string | null
}

export interface PeriodCompareScenario {
  id: string
  label: string
  currentRange: MetricPeriodRange
  previousRange: MetricPeriodRange
  csv: string
  expected: PeriodCompareExpected
}

export interface PeriodCompareFixture {
  dateColumn: string
  measureColumn: string
  aggregation: PeriodCompareAggregation
  scenarios: PeriodCompareScenario[]
}

export interface PeriodCompareResult {
  scenario: PeriodCompareScenario
  comparison: MetricPeriodComparison
}

const fixturePath = resolve(fileURLToPath(new URL('./fixture.json', import.meta.url)))

export async function loadFixture(path = fixturePath): Promise<PeriodCompareFixture> {
  return JSON.parse(await readFile(path, 'utf8')) as PeriodCompareFixture
}

export function compareScenario(fixture: PeriodCompareFixture, scenario: PeriodCompareScenario): MetricPeriodComparison {
  const table = parseCsv(scenario.csv)
  const observations = table.rows.map((row) => ({
    date: row[fixture.dateColumn] ?? '',
    value: numericValue(row[fixture.measureColumn] ?? '')
  }))
  return compareMetricPeriods(
    observations,
    fixture.aggregation,
    false,
    scenario.currentRange.startDate,
    scenario.currentRange.endDate,
    scenario.previousRange
  )
}

export function runFixture(fixture: PeriodCompareFixture): PeriodCompareResult[] {
  return fixture.scenarios.map((scenario) => {
    const comparison = compareScenario(fixture, scenario)
    assertExpected(scenario, comparison)
    return { scenario, comparison }
  })
}

export function formatComparison(result: PeriodCompareResult): string {
  const { scenario, comparison } = result
  const current = formatNumber(comparison.currentValue)
  const previous = formatNumber(comparison.previousValue)
  const difference = formatSignedNumber(comparison.difference)
  const percent = comparison.percentChange === null ? '不可比较' : `${formatSignedNumber(comparison.percentChange, 1)}%`
  const status = comparison.unavailableReason ? `；${comparison.unavailableReason}` : ''
  return `${scenario.label}：本期 ${current}，上期 ${previous}，差额 ${difference}，变化比例 ${percent}${status}`
}

async function main(): Promise<void> {
  const fixture = await loadFixture()
  const results = runFixture(fixture)
  const aggregationLabel = { sum: '求和', count: '计数', average: '均值' }[fixture.aggregation]
  console.log('MetricDeck 双时间区间指标比较样例')
  console.log(`日期字段：${fixture.dateColumn}；指标字段：${fixture.measureColumn}；聚合口径：${aggregationLabel}`)
  for (const result of results) {
    const { scenario, comparison } = result
    console.log(formatComparison(result))
    console.log(`  本期区间：${scenario.currentRange.startDate} 至 ${scenario.currentRange.endDate}；上期区间：${scenario.previousRange.startDate} 至 ${scenario.previousRange.endDate}`)
    for (const [label, coverage] of [
      ['本期', comparison.currentCoverage],
      ['上期', comparison.previousCoverage]
    ] as const) {
      if (coverage) {
        console.log(`  ${label}覆盖：日历 ${coverage.calendarDays} 天，已记录 ${coverage.recordedDays} 天，有效值 ${coverage.validValues} 个，缺失值 ${coverage.missingValues} 个`)
      }
    }
  }
  console.log(JSON.stringify(results.map(({ scenario, comparison }) => ({
    id: scenario.id,
    currentValue: comparison.currentValue,
    previousValue: comparison.previousValue,
    difference: comparison.difference,
    percentChange: comparison.percentChange,
    unavailableReason: comparison.unavailableReason
  })), null, 2))
}

function assertExpected(scenario: PeriodCompareScenario, comparison: MetricPeriodComparison): void {
  const expected = scenario.expected
  for (const field of ['currentValue', 'previousValue', 'difference', 'percentChange', 'unavailableReason'] as const) {
    const actualValue = comparison[field]
    const expectedValue = expected[field]
    if (actualValue !== expectedValue) {
      throw new Error(`${scenario.id} 的 ${field} 与样例预期不一致：实际 ${String(actualValue)}，预期 ${String(expectedValue)}`)
    }
  }
}

function formatNumber(value: number | null): string {
  return value === null ? '暂无数据' : new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

function formatSignedNumber(value: number | null, maximumFractionDigits = 2): string {
  if (value === null) return '不可比较'
  const absolute = new Intl.NumberFormat('zh-CN', { maximumFractionDigits }).format(Math.abs(value))
  if (value > 0) return `+${absolute}`
  if (value < 0) return `-${absolute}`
  return '0'
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : ''
if (invokedPath === fileURLToPath(import.meta.url)) {
  await main()
}
