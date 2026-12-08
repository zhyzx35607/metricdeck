export type GoalPeriod = 'week' | 'month'
export type ImprovementDirection = 'increase' | 'decrease'
export type MetricAggregation = 'sum' | 'count' | 'average'

export interface MetricGoal {
  metricId: string
  period: GoalPeriod
  target: number
  direction: ImprovementDirection
  aggregation?: MetricAggregation
}

export interface MetricObservation {
  date: string
  value: number
}

export interface GoalProgress {
  current: number | null
  target: number
  gap: number
  reached: boolean
  completionPercent: number | null
  periodStart: string
  periodEnd: string
}

const STORAGE_KEY = 'metricdeck.metric-goals.v1'
const DAY_MS = 24 * 60 * 60 * 1000

function dateString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function periodBounds(period: GoalPeriod, asOfDate: string): { start: string; end: string } {
  const date = new Date(`${asOfDate}T00:00:00Z`)
  if (period === 'month') {
    const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0))
    return { start: dateString(start), end: dateString(end) }
  }

  const daysSinceMonday = (date.getUTCDay() + 6) % 7
  const start = new Date(date.getTime() - daysSinceMonday * DAY_MS)
  const end = new Date(start.getTime() + 6 * DAY_MS)
  return { start: dateString(start), end: dateString(end) }
}

export function calculateGoalProgress(
  goal: MetricGoal,
  currentValue: number | null,
  observations: MetricObservation[],
  asOfDate = new Date().toISOString().slice(0, 10),
  cumulative = false
): GoalProgress {
  const { start, end } = periodBounds(goal.period, asOfDate)
  const datedObservations = [...observations]
    .filter(item => item.date <= asOfDate && Number.isFinite(item.value))
    .sort((left, right) => left.date.localeCompare(right.date))
  const periodObservation = datedObservations.filter(item => item.date >= start && item.date <= end).at(-1)
  // A cumulative series without an earlier baseline starts at zero.
  const baseline = datedObservations.filter(item => item.date < start).at(-1)?.value ?? 0
  const metricValue = currentValue !== null && Number.isFinite(currentValue) ? currentValue : null
  const cumulativeTotal = metricValue ?? periodObservation?.value ?? null
  let current: number | null
  if (cumulative) {
    current = cumulativeTotal === null ? null : cumulativeTotal - baseline
  } else {
    current = metricValue ?? periodObservation?.value ?? null
  }
  const gap = current === null
    ? 0
    : goal.direction === 'increase'
      ? goal.target - current
      : current - goal.target

  return {
    current,
    target: goal.target,
    gap,
    reached: current !== null && (goal.direction === 'increase' ? current >= goal.target : current <= goal.target),
    completionPercent: current !== null && goal.direction === 'increase' && goal.target > 0
      ? current / goal.target * 100
      : null,
    periodStart: start,
    periodEnd: end
  }
}

export function loadMetricGoals(): MetricGoal[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.flatMap((item): MetricGoal[] => {
      if (typeof item !== 'object' || item === null) return []
      const value = item as { metricId?: unknown; target?: unknown; period?: unknown; direction?: unknown; aggregation?: unknown }
      if (typeof value.metricId !== 'string' || typeof value.target !== 'number' || !Number.isFinite(value.target)) return []
      const period: GoalPeriod = value.period === 'week' ? 'week' : 'month'
      const aggregation = value.aggregation === 'sum' || value.aggregation === 'count' || value.aggregation === 'average'
        ? value.aggregation
        : undefined
      return [{
        metricId: value.metricId,
        period,
        target: value.target,
        direction: value.direction === 'decrease' ? 'decrease' : 'increase',
        ...(aggregation ? { aggregation } : {})
      }]
    })
  } catch {
    return []
  }
}

export function saveMetricGoal(goal: MetricGoal): void {
  const goals = loadMetricGoals().filter(item => item.metricId !== goal.metricId || item.period !== goal.period)
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...goals, goal]))
}

export function removeMetricGoal(metricId: string): void {
  const goals = loadMetricGoals().filter(item => item.metricId !== metricId)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(goals))
}
