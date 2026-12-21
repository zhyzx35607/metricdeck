import { describe, expect, it } from 'vitest'
import { compareMetricPeriods, type MetricPeriodObservation } from '../src/features/period-comparison/metric-comparison'

describe('compareMetricPeriods', () => {
  it('builds adjacent equal-length ranges and aggregates observations', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-03-01', value: 5 },
      { date: '2026-03-02', value: 5 },
      { date: '2026-03-04', value: 10 },
      { date: '2026-03-08', value: 10 },
      { date: '2026-03-14', value: 20 },
      { date: '2026-03-15', value: 100 }
    ]

    const result = compareMetricPeriods(observations, 'sum', false, '2026-03-08', '2026-03-14')

    expect(result.currentRange).toEqual({ startDate: '2026-03-08', endDate: '2026-03-14' })
    expect(result.previousRange).toEqual({ startDate: '2026-03-01', endDate: '2026-03-07' })
    expect(result.currentValue).toBe(30)
    expect(result.previousValue).toBe(20)
    expect(result.difference).toBe(10)
    expect(result.percentChange).toBe(50)
    expect(result.unavailableReason).toBeNull()
  })

  it('compares an explicitly selected previous range of a different length', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-02-01', value: 4 },
      { date: '2026-02-03', value: 6 },
      { date: '2026-03-08', value: 10 },
      { date: '2026-03-09', value: 20 }
    ]

    const result = compareMetricPeriods(observations, 'sum', false, '2026-03-08', '2026-03-09', {
      startDate: '2026-02-01',
      endDate: '2026-02-03'
    })

    expect(result.currentRange).toEqual({ startDate: '2026-03-08', endDate: '2026-03-09' })
    expect(result.previousRange).toEqual({ startDate: '2026-02-01', endDate: '2026-02-03' })
    expect(result.currentValue).toBe(30)
    expect(result.previousValue).toBe(10)
    expect(result.difference).toBe(20)
    expect(result.percentChange).toBe(200)
  })

  it('uses the explicit previous range for cumulative snapshot baselines', () => {
    const result = compareMetricPeriods([
      { date: '2026-01-01', value: 10 },
      { date: '2026-01-03', value: 15 },
      { date: '2026-01-05', value: 25 }
    ], 'sum', true, '2026-01-05', '2026-01-05', {
      startDate: '2026-01-01',
      endDate: '2026-01-03'
    })

    expect(result.currentValue).toBe(10)
    expect(result.currentBaseline).toBe(15)
    expect(result.previousValue).toBe(15)
    expect(result.previousBaseline).toBe(0)
    expect(result.difference).toBe(-5)
  })

  it('uses each range’s immediately preceding snapshot as its cumulative baseline', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2025-12-31', value: 100 },
      { date: '2026-01-01', value: 110 },
      { date: '2026-01-02', value: 125 },
      { date: '2026-01-03', value: 140 },
      { date: '2026-01-04', value: 150 },
      { date: '2026-01-05', value: 180 },
      { date: '2026-01-06', value: 200 }
    ]

    const result = compareMetricPeriods(observations, 'sum', true, '2026-01-05', '2026-01-06', {
      startDate: '2026-01-01',
      endDate: '2026-01-02'
    })

    expect(result.currentBaseline).toBe(150)
    expect(result.currentValue).toBe(50)
    expect(result.previousBaseline).toBe(100)
    expect(result.previousValue).toBe(25)
    expect(result.difference).toBe(25)
    expect(result.percentChange).toBe(100)
  })

  it('uses a custom previous range with a different duration and boundary', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-03-03', value: 10 },
      { date: '2026-03-04', value: 10 },
      { date: '2026-03-08', value: 10 },
      { date: '2026-03-14', value: 20 }
    ]

    const result = compareMetricPeriods(observations, 'sum', false, '2026-03-08', '2026-03-14', {
      startDate: '2026-03-03',
      endDate: '2026-03-04'
    })

    expect(result.previousRange).toEqual({ startDate: '2026-03-03', endDate: '2026-03-04' })
    expect(result.currentValue).toBe(30)
    expect(result.previousValue).toBe(20)
    expect(result.difference).toBe(10)
    expect(result.percentChange).toBe(50)
  })

  it('uses the latest observation in each range when aggregation is unspecified', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-03-14', value: 35 },
      { date: '2026-03-03', value: 5 },
      { date: '2026-03-12', value: 80 },
      { date: '2026-03-07', value: 20 },
      { date: '2026-03-08', value: 10 },
      { date: '2026-03-14', value: 40 },
      { date: '2026-03-15', value: 1000 }
    ]

    const result = compareMetricPeriods(observations, undefined, undefined, '2026-03-08', '2026-03-14')

    expect(result.currentValue).toBe(40)
    expect(result.previousValue).toBe(20)
    expect(result.difference).toBe(20)
    expect(result.percentChange).toBe(100)
    expect(result.currentBaseline).toBeNull()
    expect(result.previousBaseline).toBeNull()
    expect(result.unavailableReason).toBeNull()
  })

  it('preserves a missing latest observation when aggregation is unspecified', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-03-07', value: 20 },
      { date: '2026-03-08', value: 10 },
      { date: '2026-03-14', value: null }
    ]

    const result = compareMetricPeriods(observations, undefined, false, '2026-03-08', '2026-03-14')

    expect(result.currentValue).toBeNull()
    expect(result.previousValue).toBe(20)
    expect(result.difference).toBeNull()
    expect(result.percentChange).toBeNull()
    expect(result.unavailableReason).toBe('本期暂无数据，无法计算变化比例。')
  })

  it('uses inclusive explicit date boundaries across leap days', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2024-02-28', value: 2 },
      { date: '2024-02-29', value: 3 },
      { date: '2024-03-01', value: 7 },
      { date: '2024-03-02', value: 11 }
    ]

    const result = compareMetricPeriods(observations, 'sum', false, '2024-03-01', '2024-03-02')

    expect(result.currentRange).toEqual({ startDate: '2024-03-01', endDate: '2024-03-02' })
    expect(result.previousRange).toEqual({ startDate: '2024-02-28', endDate: '2024-02-29' })
    expect(result.currentValue).toBe(18)
    expect(result.previousValue).toBe(5)
  })

  it('builds the adjacent previous range across a year boundary', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2024-12-29', value: 1000 },
      { date: '2024-12-30', value: 4 },
      { date: '2024-12-31', value: 6 },
      { date: '2025-01-01', value: 10 },
      { date: '2025-01-02', value: 20 },
      { date: '2025-01-03', value: 1000 }
    ]

    const result = compareMetricPeriods(observations, 'sum', false, '2025-01-01', '2025-01-02')

    expect(result.currentRange).toEqual({ startDate: '2025-01-01', endDate: '2025-01-02' })
    expect(result.previousRange).toEqual({ startDate: '2024-12-30', endDate: '2024-12-31' })
    expect(result.currentValue).toBe(30)
    expect(result.previousValue).toBe(10)
    expect(result.difference).toBe(20)
    expect(result.percentChange).toBe(200)
  })

  it('reports inclusive range coverage by unique recorded day and observation', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-06-04', value: 100 },
      { date: '2026-06-05', value: null },
      { date: '2026-06-07', value: 2 },
      { date: '2026-06-07', value: 3 },
      { date: '2026-06-08', value: 4 },
      { date: '2026-06-08', value: null },
      { date: '2026-06-10', value: Number.POSITIVE_INFINITY },
      { date: '2026-06-11', value: 100 },
      { date: '2026-06-31', value: 100 }
    ]

    const result = compareMetricPeriods(observations, 'sum', false, '2026-06-08', '2026-06-10')

    expect(result.currentCoverage).toEqual({
      calendarDays: 3,
      recordedDays: 2,
      validValues: 1,
      missingValues: 2
    })
    expect(result.previousCoverage).toEqual({
      calendarDays: 3,
      recordedDays: 2,
      validValues: 2,
      missingValues: 1
    })
    expect(result.currentValue).toBe(4)
    expect(result.previousValue).toBe(5)
  })

  it('supports count and average aggregation while ignoring missing values', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-02-25', value: 2 },
      { date: '2026-02-26', value: null },
      { date: '2026-02-27', value: 8 },
      { date: '2026-02-28', value: 6 },
      { date: '2026-03-01', value: 12 }
    ]

    const count = compareMetricPeriods(observations, 'count', false, '2026-02-28', '2026-03-01')
    const average = compareMetricPeriods(observations, 'average', false, '2026-02-28', '2026-03-01')

    expect(count.previousRange).toEqual({ startDate: '2026-02-26', endDate: '2026-02-27' })
    expect(count.currentValue).toBe(2)
    expect(count.previousValue).toBe(1)
    expect(average.currentValue).toBe(9)
    expect(average.previousValue).toBe(8)
  })

  it.each(['sum', 'count', 'average', undefined] as const)('compares cumulative intervals using snapshot differences with %s aggregation', aggregation => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-02-28', value: 100 },
      { date: '2026-03-01', value: 120 },
      { date: '2026-03-05', value: 130 },
      { date: '2026-03-07', value: null },
      { date: '2026-03-10', value: 140 },
      { date: '2026-03-14', value: 145 },
      { date: '2026-03-14', value: null }
    ]

    const result = compareMetricPeriods(observations, aggregation, true, '2026-03-08', '2026-03-14')

    expect(result.currentValue).toBe(15)
    expect(result.previousValue).toBe(30)
    expect(result.currentBaseline).toBe(130)
    expect(result.previousBaseline).toBe(100)
    expect(result.currentBaselineAssumedZero).toBe(false)
    expect(result.previousBaselineAssumedZero).toBe(false)
    expect(result.difference).toBe(-15)
    expect(result.percentChange).toBe(-50)
  })

  it('uses and reports a zero baseline when no earlier cumulative snapshot exists', () => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-01-01', value: 20 },
      { date: '2026-01-03', value: 30 }
    ]

    const result = compareMetricPeriods(observations, 'sum', true, '2026-01-03', '2026-01-04')

    expect(result.currentValue).toBe(10)
    expect(result.previousValue).toBe(20)
    expect(result.currentBaseline).toBe(20)
    expect(result.previousBaseline).toBe(0)
    expect(result.currentBaselineAssumedZero).toBe(false)
    expect(result.previousBaselineAssumedZero).toBe(true)
  })

  it.each(['sum', undefined] as const)('keeps the difference when the previous value is zero with %s aggregation', aggregation => {
    const observations: MetricPeriodObservation[] = [
      { date: '2026-04-02', value: 0 },
      { date: '2026-04-03', value: 5 }
    ]

    const result = compareMetricPeriods(observations, aggregation, false, '2026-04-03', '2026-04-03')

    expect(result.currentValue).toBe(5)
    expect(result.previousValue).toBe(0)
    expect(result.difference).toBe(5)
    expect(result.percentChange).toBeNull()
    expect(result.unavailableReason).toBe('上期数值为 0，无法计算变化比例。')
  })

  it.each([
    { aggregation: 'sum', previousValue: 10 },
    { aggregation: 'count', previousValue: 1 },
    { aggregation: 'average', previousValue: 10 },
    { aggregation: undefined, previousValue: 10 }
  ] as const)('explains an empty current range with $aggregation aggregation', ({ aggregation, previousValue }) => {
    const result = compareMetricPeriods([
      { date: '2026-05-02', value: 10 }
    ], aggregation, false, '2026-05-03', '2026-05-03')

    expect(result.currentValue).toBeNull()
    expect(result.previousValue).toBe(previousValue)
    expect(result.difference).toBeNull()
    expect(result.percentChange).toBeNull()
    expect(result.unavailableReason).toBe('本期暂无数据，无法计算变化比例。')
  })

  it('explains when the previous range has no valid observations', () => {
    const result = compareMetricPeriods([
      { date: '2026-05-02', value: null },
      { date: '2026-05-03', value: 5 }
    ], 'sum', false, '2026-05-03', '2026-05-03')

    expect(result.currentValue).toBe(5)
    expect(result.previousValue).toBeNull()
    expect(result.difference).toBeNull()
    expect(result.percentChange).toBeNull()
    expect(result.unavailableReason).toBe('上期暂无数据，无法计算变化比例。')
  })

  it('explains when neither interval has valid observations', () => {
    const result = compareMetricPeriods([
      { date: '2026-05-03', value: null },
      { date: 'not-a-date', value: 10 }
    ], 'sum', false, '2026-05-03', '2026-05-03')

    expect(result.currentValue).toBeNull()
    expect(result.previousValue).toBeNull()
    expect(result.difference).toBeNull()
    expect(result.percentChange).toBeNull()
    expect(result.unavailableReason).toBe('本期和上期均暂无数据，无法计算差额或变化比例。')
  })

  it('rejects impossible or reversed explicit date boundaries', () => {
    const impossibleDate = compareMetricPeriods([], 'sum', false, '2026-02-29', '2026-03-01')
    const reversedRange = compareMetricPeriods([], 'sum', false, '2026-03-02', '2026-03-01')

    expect(impossibleDate.previousRange).toBeNull()
    expect(impossibleDate.currentCoverage).toBeNull()
    expect(impossibleDate.previousCoverage).toBeNull()
    expect(impossibleDate.unavailableReason).toBe('请填写有效的周期日期')
    expect(reversedRange.previousRange).toBeNull()
    expect(reversedRange.currentCoverage).toBeNull()
    expect(reversedRange.previousCoverage).toBeNull()
    expect(reversedRange.unavailableReason).toBe('请填写有效的周期日期')
  })

  it('rejects an impossible or reversed explicit previous range', () => {
    const impossibleRange = compareMetricPeriods([], 'sum', false, '2026-03-08', '2026-03-09', {
      startDate: '2026-02-30',
      endDate: '2026-03-01'
    })
    const reversedRange = compareMetricPeriods([], 'sum', false, '2026-03-08', '2026-03-09', {
      startDate: '2026-03-02',
      endDate: '2026-03-01'
    })

    expect(impossibleRange.previousRange).toEqual({ startDate: '2026-02-30', endDate: '2026-03-01' })
    expect(impossibleRange.currentCoverage).toBeNull()
    expect(impossibleRange.previousCoverage).toBeNull()
    expect(impossibleRange.unavailableReason).toBe('请填写有效的上期周期日期')
    expect(reversedRange.previousRange).toEqual({ startDate: '2026-03-02', endDate: '2026-03-01' })
    expect(reversedRange.currentCoverage).toBeNull()
    expect(reversedRange.previousCoverage).toBeNull()
    expect(reversedRange.unavailableReason).toBe('请填写有效的上期周期日期')
  })
})
