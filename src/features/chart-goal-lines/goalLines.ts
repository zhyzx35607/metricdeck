export type GoalLineStatus = 'met' | 'missed' | 'at'
export type TrendGoalDirection = 'higher' | 'lower'
export type TrendGoalSeries = 'primary' | 'secondary'

export interface TrendGoalConfig {
  value: number
  series: TrendGoalSeries
  direction: TrendGoalDirection
}

export interface GoalLineProgress {
  current: number | null
  target: number
  /** 当前值减去目标值；正数表示超过目标，负数表示尚有差距。 */
  gap: number | null
  status: GoalLineStatus | null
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
