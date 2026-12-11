import {
  calculateGoalLineProgress,
  type GoalLineProgress,
  type TrendGoalDirection
} from '../chart-goal-lines/goalLines'

export interface MetricTarget {
  value: number
  direction: TrendGoalDirection
  name: string
}

export type MetricChartType = 'line' | 'bar'

export function isMetricChartTypeMap(value: unknown): value is Record<string, MetricChartType> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.values(value).every(type => type === 'line' || type === 'bar')
}

export function isMetricTarget(value: unknown): value is MetricTarget {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const target = value as Partial<MetricTarget>
  return typeof target.value === 'number' && Number.isFinite(target.value) &&
    (target.direction === 'higher' || target.direction === 'lower') &&
    typeof target.name === 'string'
}

export function isMetricTargetMap(value: unknown): value is Record<string, MetricTarget> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) &&
    Object.values(value).every(isMetricTarget)
}

export function copyMetricTargets(targets: Record<string, MetricTarget>): Record<string, MetricTarget> {
  return Object.fromEntries(Object.entries(targets).map(([id, target]) => [id, {
    value: target.value,
    direction: target.direction,
    name: target.name.trim() || '目标线'
  }]))
}

export function calculateMetricTargetProgress(
  target: MetricTarget,
  values: readonly (number | null | undefined)[]
): GoalLineProgress {
  return calculateGoalLineProgress(target.value, values, target.direction)
}

export function metricTargetDescription(
  target: MetricTarget,
  values: readonly (number | null | undefined)[],
  formatValue: (value: number) => string
) {
  const progress = calculateMetricTargetProgress(target, values)
  const status = progress.status ?? 'unavailable'
  const label = status === 'met' ? '达标' : status === 'at' ? '刚好达标' : status === 'missed' ? '未达标' : '暂无数据'
  const difference = progress.gap === null ? '' : formatValue(Math.abs(progress.gap))
  const gap = status === 'unavailable' ? '暂无有效数据'
    : status === 'at' ? '与目标持平'
      : status === 'missed' ? target.direction === 'higher' ? `还差 ${difference}` : `还需降低 ${difference}`
        : target.direction === 'higher' ? `超过目标 ${difference}` : `低于目标 ${difference}`
  return {
    ...progress,
    status,
    label,
    detail: `目标 ${target.direction === 'higher' ? '≥' : '≤'} ${formatValue(target.value)} · ${gap}${target.value === 0 ? ' · 零目标按差额判断' : ''}`
  }
}

/** Use the same target-inclusive plot scale in the canvas and its HTML export. */
export function metricTargetScale(
  values: readonly (number | null | undefined)[],
  target?: MetricTarget,
  includeZero = false
): { low: number; high: number; y: (value: number) => number } {
  const finite = values.filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
  if (target && Number.isFinite(target.value)) finite.push(target.value)
  if (includeZero) finite.push(0)
  const minimum = finite.length ? Math.min(...finite) : 0
  const maximum = finite.length ? Math.max(...finite) : 1
  const padding = (maximum - minimum) * 0.12 || Math.abs(maximum) * 0.12 || 1
  const low = minimum - padding
  const high = maximum + padding
  return { low, high, y: value => 176 - ((value - low) / (high - low)) * 136 }
}
