import { dateValue, numericValue, type Aggregation, type CsvRecord } from '../csv-scorecards/data'

export interface PeriodComparisonSegment {
  value: string
  currentValue: number
  previousValue: number
  change: number
  changePercent: number | null
}

export interface PeriodComparison {
  currentTotal: number | null
  previousTotal: number | null
  change: number | null
  changePercent: number | null
  groups: PeriodComparisonSegment[]
}

/**
 * Compares two inclusive date ranges using the same sum, count, or average
 * aggregation selected by CSV scorecards. A zero comparison value has no
 * finite percentage change, so changePercent is null in that case.
 */
export function comparePeriods(
  rows: CsvRecord[],
  dateColumn: string,
  measureColumn: string,
  aggregation: Aggregation,
  currentRange: [number, number],
  previousRange: [number, number],
  dimension?: string
): PeriodComparison {
  const currentValues: number[] = []
  const previousValues: number[] = []
  const currentGroups = new Map<string, number[]>()
  const previousGroups = new Map<string, number[]>()

  for (const row of rows) {
    const date = dateValue(row[dateColumn] ?? '')
    if (date === null) continue
    const measureValue = numericValue(row[measureColumn] ?? '')
    if (measureValue === null) continue
    const value = aggregation === 'count' ? 1 : measureValue

    if (date >= currentRange[0] && date <= currentRange[1]) {
      currentValues.push(value)
      addToGroup(currentGroups, row, dimension, value)
    }
    if (date >= previousRange[0] && date <= previousRange[1]) {
      previousValues.push(value)
      addToGroup(previousGroups, row, dimension, value)
    }
  }

  const currentTotal = aggregate(currentValues, aggregation)
  const previousTotal = aggregate(previousValues, aggregation)
  const change = currentTotal === null || previousTotal === null ? null : currentTotal - previousTotal
  const changePercent = percentageChange(change, previousTotal)
  const groupNames = new Set([...currentGroups.keys(), ...previousGroups.keys()])
  const groups = [...groupNames].map((value) => {
    const currentValue = groupedValue(currentGroups.get(value), aggregation) ?? 0
    const previousValue = groupedValue(previousGroups.get(value), aggregation) ?? 0
    const segmentChange = currentValue - previousValue
    return {
      value,
      currentValue,
      previousValue,
      change: segmentChange,
      changePercent: percentageChange(segmentChange, previousValue)
    }
  }).sort((left, right) => Math.abs(right.change) - Math.abs(left.change) || left.value.localeCompare(right.value, 'zh-CN'))

  return { currentTotal, previousTotal, change, changePercent, groups }
}

function addToGroup(groups: Map<string, number[]>, row: CsvRecord, dimension: string | undefined, value: number): void {
  if (!dimension) return
  const name = row[dimension]?.trim() || '（空白）'
  const values = groups.get(name) ?? []
  values.push(value)
  groups.set(name, values)
}

function groupedValue(values: number[] | undefined, aggregation: Aggregation): number | null {
  if (!values?.length) return null
  return aggregate(values, aggregation)
}

function aggregate(values: number[], aggregation: Aggregation): number | null {
  if (!values.length) return null
  if (aggregation === 'average') {
    return values.reduce((total, value) => total + value, 0) / values.length
  }
  if (aggregation === 'count') return values.length
  return values.reduce((total, value) => total + value, 0)
}

function percentageChange(change: number | null, comparison: number | null): number | null {
  if (change === null || comparison === null || comparison === 0) return null
  return (change / Math.abs(comparison)) * 100
}
