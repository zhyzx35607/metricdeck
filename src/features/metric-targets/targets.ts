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
