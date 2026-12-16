import type { KpiMetric } from '../../types/dashboard'

export type MetricPeriodAggregation = NonNullable<KpiMetric['aggregation']>

export interface MetricPeriodObservation {
  date: string
  value: number | null
}

export interface MetricPeriodRange {
  startDate: string
  endDate: string
}

export interface MetricPeriodCoverage {
  calendarDays: number
  recordedDays: number
  validValues: number
  missingValues: number
}

export interface MetricPeriodComparison {
  currentRange: MetricPeriodRange
  previousRange: MetricPeriodRange | null
  currentCoverage: MetricPeriodCoverage | null
  previousCoverage: MetricPeriodCoverage | null
  currentValue: number | null
  previousValue: number | null
  currentBaseline: number | null
  previousBaseline: number | null
  currentBaselineAssumedZero: boolean
  previousBaselineAssumedZero: boolean
  difference: number | null
  percentChange: number | null
  unavailableReason: string | null
}

const DAY_MILLISECONDS = 86_400_000

/**
 * Compares a metric across inclusive calendar ranges. When no previous range
 * is supplied, it defaults to an adjacent range with the same duration as the
 * current range. Missing aggregation metadata uses the latest observation in
 * each date range. Cumulative metrics use the latest valid value in each
 * inclusive date range minus the latest observation before that range, or zero
 * when no prior observation exists.
 */
export function compareMetricPeriods(
  observations: readonly MetricPeriodObservation[],
  aggregation: MetricPeriodAggregation | undefined,
  cumulative: boolean | undefined,
  currentStartDate: string,
  currentEndDate: string,
  previousRangeOverride?: MetricPeriodRange
): MetricPeriodComparison {
  const currentRange = { startDate: currentStartDate, endDate: currentEndDate }
  const parsedStart = parseCalendarDate(currentStartDate)
  const parsedEnd = parseCalendarDate(currentEndDate)

  if (parsedStart === null || parsedEnd === null || parsedStart > parsedEnd) {
    return unavailableComparison(currentRange, previousRangeOverride ?? null, '请填写有效的周期日期')
  }

  const dayCount = Math.floor((parsedEnd - parsedStart) / DAY_MILLISECONDS) + 1
  const adjacentPreviousEnd = parsedStart - DAY_MILLISECONDS
  const adjacentPreviousStart = adjacentPreviousEnd - (dayCount - 1) * DAY_MILLISECONDS
  const previousRange = previousRangeOverride ?? {
    startDate: calendarDateString(adjacentPreviousStart),
    endDate: calendarDateString(adjacentPreviousEnd)
  }
  const parsedPreviousStart = parseCalendarDate(previousRange.startDate)
  const parsedPreviousEnd = parseCalendarDate(previousRange.endDate)

  if (parsedPreviousStart === null || parsedPreviousEnd === null || parsedPreviousStart > parsedPreviousEnd) {
    return unavailableComparison(currentRange, previousRange, '请填写有效的上期周期日期')
  }

  const current = calculateRangeValue(observations, aggregation, cumulative ?? false, parsedStart, parsedEnd)
  const previous = calculateRangeValue(observations, aggregation, cumulative ?? false, parsedPreviousStart, parsedPreviousEnd)
  const difference = current.value === null || previous.value === null
    ? null
    : current.value - previous.value
  const percentChange = difference === null || previous.value === 0
    ? null
    : (difference / Math.abs(previous.value)) * 100
  let unavailableReason: string | null = null
  if (current.value === null && previous.value === null) {
    unavailableReason = '本期和上期均暂无数据，无法计算差额或变化比例。'
  } else if (previous.value === null) {
    unavailableReason = '上期暂无数据，无法计算变化比例。'
  } else if (current.value === null) {
    unavailableReason = '本期暂无数据，无法计算变化比例。'
  } else if (previous.value === 0) {
    unavailableReason = '上期数值为 0，无法计算变化比例。'
  }

  return {
    currentRange,
    previousRange,
    currentCoverage: current.coverage,
    previousCoverage: previous.coverage,
    currentValue: current.value,
    previousValue: previous.value,
    currentBaseline: current.baseline,
    previousBaseline: previous.baseline,
    currentBaselineAssumedZero: current.baselineAssumedZero,
    previousBaselineAssumedZero: previous.baselineAssumedZero,
    difference,
    percentChange,
    unavailableReason
  }
}

function calculateRangeValue(
  observations: readonly MetricPeriodObservation[],
  aggregation: MetricPeriodAggregation | undefined,
  cumulative: boolean,
  rangeStart: number,
  rangeEnd: number
): { value: number | null; baseline: number | null; baselineAssumedZero: boolean; coverage: MetricPeriodCoverage } {
  const datedObservations = observations.flatMap((observation, index) => {
    const date = parseCalendarDate(observation.date)
    if (date === null) return []
    const value = typeof observation.value === 'number' && Number.isFinite(observation.value) ? observation.value : null
    return [{ date, value, index }]
  }).sort((left, right) => left.date - right.date || left.index - right.index)

  const periodValues = datedObservations.filter(observation =>
    observation.date >= rangeStart && observation.date <= rangeEnd
  )
  const coverage: MetricPeriodCoverage = {
    calendarDays: Math.floor((rangeEnd - rangeStart) / DAY_MILLISECONDS) + 1,
    recordedDays: new Set(periodValues.map(observation => observation.date)).size,
    validValues: periodValues.filter(observation => observation.value !== null).length,
    missingValues: periodValues.filter(observation => observation.value === null).length
  }

  if (!cumulative) {
    const values = periodValues.map(observation => observation.value)
    return { value: aggregate(values, aggregation), baseline: null, baselineAssumedZero: false, coverage }
  }

  const priorValues = datedObservations.filter(observation => observation.date < rangeStart && observation.value !== null)
  const latestPeriodValue = periodValues.map(observation => observation.value)
    .filter((value): value is number => value !== null)
    .at(-1)
  const baseline = priorValues.at(-1)?.value ?? 0
  return {
    value: latestPeriodValue === undefined ? null : latestPeriodValue - baseline,
    baseline,
    baselineAssumedZero: priorValues.length === 0,
    coverage
  }
}

function aggregate(values: Array<number | null>, aggregation: MetricPeriodAggregation | undefined): number | null {
  if (aggregation === undefined) return values.at(-1) ?? null
  const validValues = values.filter((value): value is number => value !== null)
  if (!validValues.length) return null
  if (aggregation === 'count') return validValues.length
  const total = validValues.reduce((sum, value) => sum + value, 0)
  return aggregation === 'average' ? total / validValues.length : total
}

function parseCalendarDate(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const milliseconds = Date.parse(`${value}T00:00:00Z`)
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString().slice(0, 10) !== value) return null
  return milliseconds
}

function calendarDateString(milliseconds: number): string {
  return new Date(milliseconds).toISOString().slice(0, 10)
}

function unavailableComparison(
  currentRange: MetricPeriodRange,
  previousRange: MetricPeriodRange | null,
  unavailableReason: string
): MetricPeriodComparison {
  return {
    currentRange,
    previousRange,
    currentCoverage: null,
    previousCoverage: null,
    currentValue: null,
    previousValue: null,
    currentBaseline: null,
    previousBaseline: null,
    currentBaselineAssumedZero: false,
    previousBaselineAssumedZero: false,
    difference: null,
    percentChange: null,
    unavailableReason
  }
}
