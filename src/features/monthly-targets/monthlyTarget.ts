export interface MonthlyTarget {
  metricId: string
  month: string
  target: number
}

export interface MonthlyObservation {
  date: string
  value: number
}

export interface MonthlyTargetCalculationOptions {
  asOfDate?: string
  dateFrom?: string
  dateTo?: string
}

export interface MonthlyTargetProgress {
  actual: number | null
  target: number
  completionPercent: number | null
  remaining: number
  exceeded: number
  month: string
  periodStart: string
  periodEnd: string
  dataCutoffDate: string | null
}

const STORAGE_KEY = 'metricdeck.monthly-targets.v1'

export function calculateMonthlyTargetProgress(
  target: MonthlyTarget,
  observations: MonthlyObservation[],
  options: MonthlyTargetCalculationOptions = {}
): MonthlyTargetProgress {
  const [year, monthNumber] = target.month.split('-').map(Number)
  const monthStart = new Date(Date.UTC(year!, monthNumber! - 1, 1))
  const monthEnd = new Date(Date.UTC(year!, monthNumber!, 0))
  const periodStart = dateString(monthStart)
  const periodEnd = dateString(monthEnd)
  const start = maxDate(periodStart, options.dateFrom)
  const datedObservations = observations
    .filter(item => isDate(item.date) && Number.isFinite(item.value))
    .sort((left, right) => left.date.localeCompare(right.date))
  const requestedEnd = minDate(periodEnd, options.dateTo, options.asOfDate) ?? periodEnd
  const relevant = datedObservations.filter(item => item.date >= start && item.date <= requestedEnd)
  const cutoff = relevant.at(-1)?.date ?? null
  const actual = relevant.length
    ? relevant.reduce((sum, item) => sum + item.value, 0)
    : null

  const remaining = actual === null ? 0 : Math.max(target.target - actual, 0)
  const exceeded = actual === null ? 0 : Math.max(actual - target.target, 0)
  return {
    actual,
    target: target.target,
    completionPercent: actual === null ? null : actual / target.target * 100,
    remaining,
    exceeded,
    month: target.month,
    periodStart,
    periodEnd,
    dataCutoffDate: cutoff
  }
}

export function loadMonthlyTargets(): MonthlyTarget[] {
  if (typeof localStorage === 'undefined') return []
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved.flatMap((item): MonthlyTarget[] => isMonthlyTarget(item) ? [item] : [])
  } catch {
    return []
  }
}

export function saveMonthlyTarget(target: MonthlyTarget): void {
  if (!isMonthlyTarget(target)) throw new Error('月度目标需要有效指标、月份和正数目标值。')
  const targets = loadMonthlyTargets().filter(item => item.metricId !== target.metricId || item.month !== target.month)
  targets.push(target)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(targets))
}

export function removeMonthlyTarget(metricId: string, month: string): void {
  const targets = loadMonthlyTargets().filter(item => item.metricId !== metricId || item.month !== month)
  localStorage.setItem(STORAGE_KEY, JSON.stringify(targets))
}

function isMonthlyTarget(value: unknown): value is MonthlyTarget {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Partial<MonthlyTarget>
  return typeof item.metricId === 'string' && item.metricId.length > 0
    && typeof item.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(item.month)
    && typeof item.target === 'number' && Number.isFinite(item.target) && item.target > 0
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function dateString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function minDate(...values: Array<string | undefined>): string | null {
  const dates = values.filter((value): value is string => value !== undefined && isDate(value))
  return dates.length ? dates.reduce((left, right) => left < right ? left : right) : null
}

function maxDate(left: string, right?: string): string {
  return right && isDate(right) && right > left ? right : left
}
