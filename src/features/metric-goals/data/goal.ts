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
  value: number | null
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

function isGoalPeriod(value: unknown): value is GoalPeriod {
  return value === 'week' || value === 'month'
}

function isImprovementDirection(value: unknown): value is ImprovementDirection {
  return value === 'increase' || value === 'decrease'
}

function isMetricAggregation(value: unknown): value is MetricAggregation {
  return value === 'sum' || value === 'count' || value === 'average'
}

function hasFiniteObservationValue(item: MetricObservation): item is MetricObservation & { value: number } {
  return typeof item.value === 'number' && Number.isFinite(item.value)
}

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
    .filter(item => item.date <= asOfDate)
    .filter(hasFiniteObservationValue)
    .sort((left, right) => left.date.localeCompare(right.date))
  const periodObservation = datedObservations.filter(item => item.date >= start && item.date <= end).at(-1)
  // A cumulative series without an earlier baseline starts at zero.
  const baseline = datedObservations.filter(item => item.date < start).at(-1)?.value ?? 0
  const metricValue = currentValue !== null && Number.isFinite(currentValue) ? currentValue : null
  // A supplied history is authoritative for period availability. Keep the
  // single-value fallback for callers that have no dated history at all.
  const periodValue = periodObservation?.value ?? null
  const resolvedValue = observations.length > 0
    ? periodObservation === undefined ? null : metricValue ?? periodValue
    : metricValue ?? periodValue
  let current: number | null
  if (cumulative) {
    current = resolvedValue === null ? null : resolvedValue - baseline
  } else {
    current = resolvedValue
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
      const value = item as Record<string, unknown>
      if (typeof value.metricId !== 'string') return []
      if (typeof value.target !== 'number' || !Number.isFinite(value.target)) return []
      const period: GoalPeriod = value.period === 'week' ? 'week' : 'month'
      const direction: ImprovementDirection = value.direction === 'decrease' ? 'decrease' : 'increase'
      return [{
        metricId: value.metricId,
        period,
        target: value.target,
        direction,
        ...(isMetricAggregation(value.aggregation) ? { aggregation: value.aggregation } : {})
      }]
    })
  } catch {
    return []
  }
}

export function saveMetricGoal(goal: MetricGoal): void {
  if (typeof localStorage === 'undefined') return
  if (typeof goal.metricId !== 'string' || !goal.metricId.trim()) return
  if (!isGoalPeriod(goal.period) || !isImprovementDirection(goal.direction)) return
  if (typeof goal.target !== 'number' || !Number.isFinite(goal.target)) return
  if (goal.aggregation !== undefined && !isMetricAggregation(goal.aggregation)) return

  const goals = loadMetricGoals().filter(item => item.metricId !== goal.metricId || item.period !== goal.period)
  writeMetricGoals([...goals, goal])
}

export function removeMetricGoal(metricId: string, period?: GoalPeriod): void {
  if (typeof localStorage === 'undefined' || typeof metricId !== 'string' || !metricId.trim()) return
  if (period !== undefined && !isGoalPeriod(period)) return

  const goals = loadMetricGoals().filter(item => item.metricId !== metricId || (period !== undefined && item.period !== period))
  writeMetricGoals(goals)
}

function writeMetricGoals(goals: MetricGoal[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(goals))
  } catch {
    // Storage can be unavailable or full, so persistence must not break dashboard interactions.
  }
}
