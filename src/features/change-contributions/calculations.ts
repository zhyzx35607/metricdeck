import { dateValue, numericValue, type CsvRecord } from '../csv-scorecards/data'

export type ContributionMetricType = 'sum' | 'count' | 'average' | 'ratio'

export interface ContributionSegment {
  value: string
  currentValue: number
  previousValue: number
  contribution: number
}

export interface ContributionAnalysis {
  currentTotal: number
  previousTotal: number
  totalChange: number
  segments: ContributionSegment[]
}

/** 按两个明确的日期区间拆分可加指标的变化。 */
export function compareContributions(
  rows: CsvRecord[],
  dateColumn: string,
  dimension: string,
  metricType: 'sum' | 'count',
  currentRange: [number, number],
  previousRange: [number, number],
  measureColumn = ''
): ContributionAnalysis {
  const current = new Map<string, number>()
  const previous = new Map<string, number>()

  for (const row of rows) {
    const date = dateValue(row[dateColumn] ?? '')
    if (date === null) continue

    const value = metricType === 'count' ? 1 : numericValue(row[measureColumn] ?? '')
    if (value === null) continue
    const category = row[dimension]?.trim() || '（空白）'
    if (date >= currentRange[0] && date <= currentRange[1]) current.set(category, (current.get(category) ?? 0) + value)
    if (date >= previousRange[0] && date <= previousRange[1]) previous.set(category, (previous.get(category) ?? 0) + value)
  }

  const categories = new Set([...current.keys(), ...previous.keys()])
  const segments = [...categories].map((value) => {
    const currentValue = current.get(value) ?? 0
    const previousValue = previous.get(value) ?? 0
    return { value, currentValue, previousValue, contribution: currentValue - previousValue }
  }).sort((left, right) => Math.abs(right.contribution) - Math.abs(left.contribution) || left.value.localeCompare(right.value, 'zh-CN'))

  const currentTotal = segments.reduce((total, segment) => total + segment.currentValue, 0)
  const previousTotal = segments.reduce((total, segment) => total + segment.previousValue, 0)
  return { currentTotal, previousTotal, totalChange: currentTotal - previousTotal, segments }
}
