import type { KpiMetric } from '../../types/dashboard'
import type { MetricPeriodRange } from '../period-comparison/metric-comparison'

export interface MetricTimeSeriesCsv {
  csv: string | null
  rowCount: number
  emptyMessage: string
}

export function getMetricTimeSeriesObservations(
  metric: KpiMetric | undefined,
  range: MetricPeriodRange
): NonNullable<KpiMetric['observations']> {
  const { startDate, endDate } = range
  if ((startDate && !isCalendarDate(startDate)) || (endDate && !isCalendarDate(endDate))) return []
  if (startDate && endDate && startDate > endDate) return []

  return (metric?.observations ?? [])
    .filter(({ date }) => isCalendarDate(date) && (!startDate || date >= startDate) && (!endDate || date <= endDate))
    .slice()
    .sort((left, right) => left.date.localeCompare(right.date))
}

export function buildMetricTimeSeriesCsv(
  metric: KpiMetric | undefined,
  range: MetricPeriodRange
): MetricTimeSeriesCsv {
  const { startDate, endDate } = range
  if ((startDate && !isCalendarDate(startDate)) || (endDate && !isCalendarDate(endDate))) {
    return { csv: null, rowCount: 0, emptyMessage: '请填写有效的本期日期范围后再导出。' }
  }
  if (startDate && endDate && startDate > endDate) {
    return { csv: null, rowCount: 0, emptyMessage: '开始日期不能晚于结束日期，请调整本期日期范围后再导出。' }
  }

  const observations = getMetricTimeSeriesObservations(metric, range)

  if (observations.length === 0) {
    return { csv: null, rowCount: 0, emptyMessage: '当前日期范围内没有带日期的观测记录，无法导出时间序列。' }
  }

  const rows = observations.map(({ date, value }) => {
    const numericValue = value !== null && Number.isFinite(value) ? String(value) : ''
    return `${date},${numericValue}`
  })

  return {
    csv: `\uFEFF${['日期,指标值', ...rows].join('\r\n')}`,
    rowCount: observations.length,
    emptyMessage: ''
  }
}

function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}
