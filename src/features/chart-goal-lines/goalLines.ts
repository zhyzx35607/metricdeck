import type { KpiMetric, TrendSeriesConfig } from '../../types/dashboard'

export type GoalLineStatus = 'met' | 'missed' | 'at'
export type TrendGoalDirection = 'higher' | 'lower'
export type TrendGoalSeries = 'primary' | 'secondary'

export interface TrendGoalConfig {
  value: number
  series: TrendGoalSeries
  direction: TrendGoalDirection
  /** Older saved dashboards have no name and display the default target label. */
  name?: string
}

export type TrendGoalConfigs = Record<string, TrendGoalConfig | null>

export const trendGoalStorageKey = 'metricdeck.trend-goals.v1'

type GoalStorage = Pick<Storage, 'getItem' | 'setItem'>

function browserStorage(): GoalStorage | undefined {
  return typeof localStorage === 'undefined' ? undefined : localStorage
}

export function isTrendGoalConfig(value: unknown): value is TrendGoalConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const goal = value as Partial<TrendGoalConfig>
  return Number.isFinite(goal.value) &&
    (goal.series === 'primary' || goal.series === 'secondary') &&
    (goal.direction === 'higher' || goal.direction === 'lower') &&
    (goal.name === undefined || typeof goal.name === 'string')
}

export function loadTrendGoalConfigs(storage: GoalStorage | undefined = browserStorage()): TrendGoalConfigs {
  if (!storage) return {}
  try {
    const saved: unknown = JSON.parse(storage.getItem(trendGoalStorageKey) ?? '{}')
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {}
    return Object.fromEntries(Object.entries(saved).flatMap(([dashboardId, goal]) => {
      if (goal === null) return [[dashboardId, null]]
      return isTrendGoalConfig(goal) ? [[dashboardId, { ...goal }]] : []
    }))
  } catch {
    return {}
  }
}

export function saveTrendGoalConfigs(configs: TrendGoalConfigs, storage: GoalStorage | undefined = browserStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(trendGoalStorageKey, JSON.stringify(configs))
    return true
  } catch {
    return false
  }
}

export interface GoalLineProgress {
  current: number | null
  target: number
  /** 当前值减去目标值；正数表示超过目标，负数表示尚有差距。 */
  gap: number | null
  status: GoalLineStatus | null
}

export interface MetricTrendGoal {
  config: TrendGoalConfig
  progress: GoalLineProgress
}

/** A trend target belongs to a card only when both the label and unit match. */
export function getMetricTrendGoal(trend: TrendSeriesConfig, metric: Pick<KpiMetric, 'label' | 'unit'>): MetricTrendGoal | null {
  const config = trend.goalLine
  if (!config) return null
  const label = config.series === 'primary' ? trend.primaryLabel : trend.secondaryLabel
  const unit = config.series === 'primary' ? trend.primaryUnit : trend.secondaryUnit
  if (metric.label !== label || metric.unit !== unit) return null
  return {
    config,
    progress: calculateGoalLineProgress(config.value, trend.points.map(point => point[config.series]), config.direction)
  }
}

/**
 * Trend points are ordered from oldest to newest. Ignore missing or invalid
 * readings so a trailing gap does not hide the most recent usable value.
 */
export function calculateGoalLineProgress(
  target: number,
  values: readonly (number | null | undefined)[],
  direction: TrendGoalDirection
): GoalLineProgress {
  let current: number | null = null
  for (let index = values.length - 1; index >= 0; index -= 1) {
    const value = values[index]
    if (typeof value === 'number' && Number.isFinite(value)) {
      current = value
      break
    }
  }

  if (!Number.isFinite(target) || current === null) {
    return { current, target, gap: null, status: null }
  }

  const gap = current - target
  return {
    current,
    target,
    gap,
    status: gap === 0 ? 'at' : (direction === 'higher' ? gap > 0 : gap < 0) ? 'met' : 'missed'
  }
}

export function formatGoalLineValue(value: number, unit = ''): string {
  const amount = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
  return unit ? `${amount} ${unit}` : amount
}
