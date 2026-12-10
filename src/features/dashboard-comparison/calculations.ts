import type { DashboardDataset, KpiMetric } from '../../types/dashboard'

export interface DashboardMetricComparison {
  key: string
  label: string
  unit: string
  points: Array<{ date: string; left: number; right: number }>
  min: number
  max: number
}

/** Match metrics by visible name and unit, then keep only dates both dashboards recorded. */
export function compareDashboardMetrics(
  first: DashboardDataset | undefined,
  second: DashboardDataset | undefined,
  range: { startDate?: string; endDate?: string } = {}
): DashboardMetricComparison[] {
  if (!first || !second) return []

  const secondMetrics = new Map<string, KpiMetric>()
  for (const metric of second.kpis) {
    const key = metricKey(metric.label, metric.unit)
    if (!secondMetrics.has(key)) secondMetrics.set(key, metric)
  }

  const seen = new Set<string>()
  return first.kpis.flatMap(metric => {
    const key = metricKey(metric.label, metric.unit)
    if (seen.has(key)) return []
    seen.add(key)

    const matchingMetric = secondMetrics.get(key)
    if (!matchingMetric) return []

    const leftValues = observationsByDate(metric)
    const rightValues = observationsByDate(matchingMetric)
    const points = [...leftValues.keys()]
      .filter(date => rightValues.has(date) && (!range.startDate || date >= range.startDate) && (!range.endDate || date <= range.endDate))
      .sort()
      .map(date => ({ date, left: leftValues.get(date)!, right: rightValues.get(date)! }))
    if (!points.length) return []

    const values = points.flatMap(point => [point.left, point.right])
    return [{ key, label: metric.label, unit: metric.unit, points, min: Math.min(...values), max: Math.max(...values) }]
  })
}

function observationsByDate(metric: KpiMetric): Map<string, number> {
  const values = new Map<string, number>()
  for (const observation of metric.observations ?? []) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(observation.date) && Number.isFinite(observation.value)) {
      values.set(observation.date, observation.value)
    }
  }
  return values
}

function metricKey(label: string, unit: string): string {
  return `${label.trim().toLocaleLowerCase()}::${unit.trim()}`
}
