export type GoalPeriod = 'month' | 'quarter'
export type GoalPacing = 'calendar' | 'weekdays'
export type GoalStatus = 'not-started' | 'no-data' | 'on-track' | 'behind' | 'completed' | 'ended'

export interface MetricObservation {
  date: string
  value: number
}

export interface MetricGoal {
  metricId: string
  period: GoalPeriod
  periodStart: string
  baseline: number
  target: number
  pacing: GoalPacing
}

export interface GoalProgress {
  actual: number
  planned: number
  remaining: number
  requiredDailyPace: number | null
  projection: number | null
  elapsedDays: number
  remainingDays: number
  progressPercent: number
  status: GoalStatus
  hasObservation: boolean
  periodEnd: string
}

const STORAGE_KEY = 'metricdeck.metric-goals.v1'
const DAY_MS = 24 * 60 * 60 * 1000

function dateValue(date: string): number {
  return Date.parse(`${date}T00:00:00Z`)
}

function dateString(value: number): string {
  return new Date(value).toISOString().slice(0, 10)
}

function getPeriodEnd(goal: MetricGoal): string {
  const start = new Date(dateValue(goal.periodStart))
  if (goal.period === 'month') {
    return dateString(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0))
  }
  return dateString(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 3, 0))
}

function pacingDayCount(startDate: string, endDate: string, pacing: GoalPacing): number {
  const start = dateValue(startDate)
  const end = dateValue(endDate)
  if (end < start) return 0

  let count = 0
  for (let day = start; day <= end; day += DAY_MS) {
    const weekday = new Date(day).getUTCDay()
    if (pacing === 'calendar' || (weekday !== 0 && weekday !== 6)) count += 1
  }
  return count
}

export function calculateGoalProgress(
  goal: MetricGoal,
  observations: MetricObservation[],
  asOfDate = new Date().toISOString().slice(0, 10)
): GoalProgress {
  const periodEnd = getPeriodEnd(goal)
  const fullPeriodDays = pacingDayCount(goal.periodStart, periodEnd, goal.pacing)
  const lastElapsedDate = asOfDate < periodEnd ? asOfDate : periodEnd
  const elapsedDays = asOfDate < goal.periodStart
    ? 0
    : pacingDayCount(goal.periodStart, lastElapsedDate, goal.pacing)
  const remainingStart = asOfDate < goal.periodStart
    ? goal.periodStart
    : dateString(dateValue(lastElapsedDate) + DAY_MS)
  const remainingDays = asOfDate > periodEnd
    ? 0
    : pacingDayCount(remainingStart, periodEnd, goal.pacing)
  const validObservations = observations
    .filter(item => item.date >= goal.periodStart && item.date <= lastElapsedDate && Number.isFinite(item.value))
    .sort((left, right) => left.date.localeCompare(right.date))
  const latestObservation = validObservations.at(-1)
  const actual = latestObservation?.value ?? goal.baseline
  const hasObservation = latestObservation !== undefined
  const totalProgress = goal.target - goal.baseline
  const planned = fullPeriodDays === 0
    ? goal.target
    : goal.baseline + totalProgress * (elapsedDays / fullPeriodDays)
  const remaining = Math.max(0, goal.target - actual)
  const requiredDailyPace = remainingDays > 0 ? remaining / remainingDays : (remaining === 0 ? 0 : null)
  const projection = elapsedDays > 0
    ? goal.baseline + (actual - goal.baseline) * (fullPeriodDays / elapsedDays)
    : null
  const progressPercent = totalProgress > 0
    ? Math.max(0, ((actual - goal.baseline) / totalProgress) * 100)
    : (actual >= goal.target ? 100 : 0)
  let status: GoalStatus
  if (actual >= goal.target) status = 'completed'
  else if (asOfDate > periodEnd) status = 'ended'
  else if (asOfDate < goal.periodStart) status = 'not-started'
  else if (!hasObservation) status = 'no-data'
  else status = actual >= planned ? 'on-track' : 'behind'

  return {
    actual,
    planned,
    remaining,
    requiredDailyPace,
    projection,
    elapsedDays,
    remainingDays,
    progressPercent,
    status,
    hasObservation,
    periodEnd
  }
}

export function loadMetricGoals(): MetricGoal[] {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (!saved) return []
  return JSON.parse(saved) as MetricGoal[]
}

export function saveMetricGoal(goal: MetricGoal): void {
  const goals = loadMetricGoals().filter(item => item.metricId !== goal.metricId)
  localStorage.setItem(STORAGE_KEY, JSON.stringify([...goals, goal]))
}

export function removeMetricGoal(metricId: string): void {
  const goals = loadMetricGoals().filter(item => item.metricId !== metricId)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(goals))
}
