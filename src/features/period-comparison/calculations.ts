import { dateValue, numericValue, type Aggregation, type CsvRecord } from '../csv-scorecards/data'

export type PeriodComparisonStatus = 'comparable' | 'no-data' | 'not-comparable'
export type PeriodComparisonGroupStatus = 'new' | 'disappeared' | 'increased' | 'decreased' | 'unchanged'

export interface MetricValueComparison {
  currentValue: number | null
  previousValue: number | null
  change: number | null
  changePercent: number | null
  changeStatus: PeriodComparisonStatus
  changePercentStatus: PeriodComparisonStatus
}

export interface PeriodDataCoverage {
  calendarDays: number
  recordedDays: number
  validDays: number
  missingValues: number
}

export interface PeriodComparisonSegment {
  value: string
  currentValue: number
  previousValue: number
  change: number
  currentPresent: boolean
  previousPresent: boolean
  groupStatus: PeriodComparisonGroupStatus
  changePercent: number | null
  changeStatus: 'comparable'
  changePercentStatus: PeriodComparisonStatus
}

export interface PeriodComparison {
  currentTotal: number | null
  previousTotal: number | null
  change: number | null
  changePercent: number | null
  changeStatus: PeriodComparisonStatus
  changePercentStatus: PeriodComparisonStatus
  currentCoverage: PeriodDataCoverage
  previousCoverage: PeriodDataCoverage
  groups: PeriodComparisonSegment[]
}

const DAY_MILLISECONDS = 86_400_000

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
  const currentRecordedDates = new Set<number>()
  const previousRecordedDates = new Set<number>()
  const currentValidDates = new Set<number>()
  const previousValidDates = new Set<number>()
  let currentMissingValues = 0
  let previousMissingValues = 0

  for (const row of rows) {
    const date = dateValue(row[dateColumn] ?? '')
    if (date === null) continue
    const inCurrentRange = date >= currentRange[0] && date <= currentRange[1]
    const inPreviousRange = date >= previousRange[0] && date <= previousRange[1]
    if (!inCurrentRange && !inPreviousRange) continue

    const measureValue = numericValue(row[measureColumn] ?? '')
    if (inCurrentRange) {
      currentRecordedDates.add(date)
      if (measureValue === null) currentMissingValues += 1
      else currentValidDates.add(date)
    }
    if (inPreviousRange) {
      previousRecordedDates.add(date)
      if (measureValue === null) previousMissingValues += 1
      else previousValidDates.add(date)
    }
    if (measureValue === null) continue

    const value = aggregation === 'count' ? 1 : measureValue
    if (inCurrentRange) {
      currentValues.push(value)
      addToGroup(currentGroups, row, dimension, value)
    }
    if (inPreviousRange) {
      previousValues.push(value)
      addToGroup(previousGroups, row, dimension, value)
    }
  }

  const currentTotal = aggregate(currentValues, aggregation)
  const previousTotal = aggregate(previousValues, aggregation)
  const totalComparison = compareMetricValues(currentTotal, previousTotal)
  const groupNames = new Set([...currentGroups.keys(), ...previousGroups.keys()])
  const groups = [...groupNames].map((value) => {
    const currentGroupValues = currentGroups.get(value)
    const previousGroupValues = previousGroups.get(value)
    const currentValue = groupedValue(currentGroupValues, aggregation) ?? 0
    const previousValue = groupedValue(previousGroupValues, aggregation) ?? 0
    const comparison = compareMetricValues(currentValue, previousValue)
    const change = currentValue - previousValue
    const currentPresent = currentGroupValues !== undefined
    const previousPresent = previousGroupValues !== undefined
    return {
      value,
      currentValue,
      previousValue,
      change,
      currentPresent,
      previousPresent,
      groupStatus: groupStatus(currentPresent, previousPresent, change),
      changePercent: comparison.changePercent,
      changeStatus: comparison.changeStatus,
      changePercentStatus: comparison.changePercentStatus
    }
  }).sort((left, right) => Math.abs(right.change) - Math.abs(left.change) || left.value.localeCompare(right.value, 'zh-CN'))

  return {
    currentTotal: totalComparison.currentValue,
    previousTotal: totalComparison.previousValue,
    change: totalComparison.change,
    changePercent: totalComparison.changePercent,
    changeStatus: totalComparison.changeStatus,
    changePercentStatus: totalComparison.changePercentStatus,
    currentCoverage: {
      calendarDays: rangeCalendarDays(currentRange),
      recordedDays: currentRecordedDates.size,
      validDays: currentValidDates.size,
      missingValues: currentMissingValues
    },
    previousCoverage: {
      calendarDays: rangeCalendarDays(previousRange),
      recordedDays: previousRecordedDates.size,
      validDays: previousValidDates.size,
      missingValues: previousMissingValues
    },
    groups
  }
}

/** Compares two pre-aggregated values while preserving missing and zero-baseline states. */
export function compareMetricValues(currentValue: number | null, previousValue: number | null): MetricValueComparison {
  const changeStatus = comparisonStatus(currentValue, previousValue)
  const change = currentValue === null || previousValue === null ? null : currentValue - previousValue
  return {
    currentValue,
    previousValue,
    change,
    changePercent: percentageChange(change, previousValue),
    changeStatus,
    changePercentStatus: percentageStatus(changeStatus, previousValue)
  }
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

function comparisonStatus(current: number | null, previous: number | null): PeriodComparisonStatus {
  if (current === null && previous === null) return 'no-data'
  if (current === null || previous === null) return 'not-comparable'
  return 'comparable'
}

function percentageStatus(status: PeriodComparisonStatus, previous: number | null): PeriodComparisonStatus {
  if (status !== 'comparable') return status
  return previous === 0 ? 'not-comparable' : 'comparable'
}

function groupStatus(currentPresent: boolean, previousPresent: boolean, change: number): PeriodComparisonGroupStatus {
  if (currentPresent && !previousPresent) return 'new'
  if (!currentPresent && previousPresent) return 'disappeared'
  if (change > 0) return 'increased'
  if (change < 0) return 'decreased'
  return 'unchanged'
}

function rangeCalendarDays(range: [number, number]): number {
  return Math.max(0, Math.floor((range[1] - range[0]) / DAY_MILLISECONDS) + 1)
}
