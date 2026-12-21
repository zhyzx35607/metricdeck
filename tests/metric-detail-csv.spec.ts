import { describe, expect, it } from 'vitest'
import { buildMetricTimeSeriesCsv, getMetricTimeSeriesObservations } from '../src/features/metric-detail/export'
import type { KpiMetric } from '../src/types/dashboard'

function metricWithObservations(observations: KpiMetric['observations']): KpiMetric {
  return {
    id: 'sales',
    label: '销售额',
    value: 100,
    unit: '元',
    deltaPercent: 0,
    sparkline: [],
    observations
  }
}

describe('metric detail time-series CSV', () => {
  it('provides the same valid, range-limited, sorted observations for the detail history', () => {
    const metric = metricWithObservations([
      { date: '2026-03-15', value: 999 },
      { date: 'not-a-date', value: 1000 },
      { date: '2026-03-14', value: -1234.56789 },
      { date: '2026-03-08', value: 0 }
    ])

    expect(getMetricTimeSeriesObservations(metric, { startDate: '2026-03-08', endDate: '2026-03-14' })).toEqual([
      { date: '2026-03-08', value: 0 },
      { date: '2026-03-14', value: -1234.56789 }
    ])
    expect(metric.observations?.map(({ date }) => date)).toEqual([
      '2026-03-15', 'not-a-date', '2026-03-14', '2026-03-08'
    ])
  })

  it('exports raw values within inclusive dates using UTF-8 BOM and CRLF', () => {
    const metric = metricWithObservations([
      { date: '2026-03-15', value: 999 },
      { date: '2026-03-14', value: -1234.56789 },
      { date: '2026-03-01', value: 1 },
      { date: '2026-03-08', value: 0 }
    ])

    const result = buildMetricTimeSeriesCsv(metric, { startDate: '2026-03-08', endDate: '2026-03-14' })

    expect(result).toEqual({
      csv: '\uFEFF日期,指标值\r\n2026-03-08,0\r\n2026-03-14,-1234.56789',
      rowCount: 2,
      emptyMessage: ''
    })
    expect(metric.observations?.map(({ date }) => date)).toEqual([
      '2026-03-15', '2026-03-14', '2026-03-01', '2026-03-08'
    ])
  })

  it('exports cumulative observations as raw snapshots rather than period deltas', () => {
    const metric = {
      ...metricWithObservations([
        { date: '2026-10-01', value: 0 },
        { date: '2026-10-31', value: 280000 },
        { date: '2026-11-30', value: 640000 }
      ]),
      cumulative: true
    }

    const result = buildMetricTimeSeriesCsv(metric, { startDate: '2026-10-31', endDate: '2026-11-30' })

    expect(result).toEqual({
      csv: '\uFEFF日期,指标值\r\n2026-10-31,280000\r\n2026-11-30,640000',
      rowCount: 2,
      emptyMessage: ''
    })
  })

  it('preserves missing and nonfinite values as blank cells', () => {
    const metric = metricWithObservations([
      { date: '2024-02-28', value: null },
      { date: '2024-02-29', value: Number.NaN },
      { date: '2024-03-01', value: Number.POSITIVE_INFINITY },
      { date: '2024-03-02', value: 0 }
    ])

    const result = buildMetricTimeSeriesCsv(metric, { startDate: '', endDate: '' })

    expect(result.csv).toBe('\uFEFF日期,指标值\r\n2024-02-28,\r\n2024-02-29,\r\n2024-03-01,\r\n2024-03-02,0')
    expect(result.rowCount).toBe(4)
  })

  it('supports open date bounds and retains duplicate-date source order', () => {
    const metric = metricWithObservations([
      { date: '2026-03-10', value: 10 },
      { date: '2026-03-08', value: 8 },
      { date: '2026-03-10', value: 20 }
    ])

    expect(buildMetricTimeSeriesCsv(metric, { startDate: '2026-03-10', endDate: '' }).csv)
      .toBe('\uFEFF日期,指标值\r\n2026-03-10,10\r\n2026-03-10,20')
    expect(buildMetricTimeSeriesCsv(metric, { startDate: '', endDate: '2026-03-08' }).csv)
      .toBe('\uFEFF日期,指标值\r\n2026-03-08,8')
  })

  it('omits malformed calendar dates', () => {
    const metric = metricWithObservations([
      { date: '2026-02-29', value: 1 },
      { date: '2026-3-01', value: 2 },
      { date: 'not-a-date', value: 3 },
      { date: '2026-03-01', value: 4 }
    ])

    expect(buildMetricTimeSeriesCsv(metric, { startDate: '', endDate: '' }).csv)
      .toBe('\uFEFF日期,指标值\r\n2026-03-01,4')
  })

  it.each([
    undefined,
    metricWithObservations(undefined),
    metricWithObservations([]),
    metricWithObservations([{ date: '2026-03-01', value: 1 }])
  ])('provides an empty-result message when no dated records match', metric => {
    const result = buildMetricTimeSeriesCsv(metric, { startDate: '2026-03-08', endDate: '2026-03-14' })

    expect(result.csv).toBeNull()
    expect(result.rowCount).toBe(0)
    expect(result.emptyMessage).toContain('没有带日期的观测记录')
  })

  it.each([
    { startDate: '2026-03-14', endDate: '2026-03-08' },
    { startDate: '2026-02-29', endDate: '2026-03-14' },
    { startDate: '', endDate: 'invalid' }
  ])('provides a message for an invalid date range', range => {
    const metric = metricWithObservations([{ date: '2026-03-08', value: 1 }])

    const result = buildMetricTimeSeriesCsv(metric, range)

    expect(result.csv).toBeNull()
    expect(result.rowCount).toBe(0)
    expect(result.emptyMessage).toContain('日期范围')
  })
})
