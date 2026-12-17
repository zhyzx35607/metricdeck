import type { KpiMetric } from '../../types/dashboard'

export function formatMetricPeriodValue(value: number | null, metric: KpiMetric): string {
  if (value === null || !Number.isFinite(value)) return '暂无数据'
  const decimals = metric.decimals ?? 2
  const formatted = value.toLocaleString('zh-CN', { maximumFractionDigits: decimals, minimumFractionDigits: metric.decimals ?? 0 })
  return metric.unit ? `${formatted} ${metric.unit}` : formatted
}

export function formatMetricPeriodDifference(value: number | null, metric: KpiMetric): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const decimals = metric.decimals ?? 2
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  const formatted = Math.abs(value).toLocaleString('zh-CN', { maximumFractionDigits: decimals, minimumFractionDigits: metric.decimals ?? 0 })
  return `${sign}${formatted}${metric.unit ? ` ${metric.unit}` : ''}`
}

export function formatMetricPeriodPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—'
  const sign = value > 0 ? '+' : value < 0 ? '−' : ''
  return `${sign}${Math.abs(value).toLocaleString('zh-CN', { maximumFractionDigits: 2 })}%`
}
