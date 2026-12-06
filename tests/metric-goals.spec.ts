import { describe, expect, it } from 'vitest'
import { calculateGoalProgress, type MetricGoal } from '../src/features/metric-goals/data/goal'

describe('指标目标进度', () => {
  it('按周一到周日计算周目标，并在指标值缺失时采用本期最新观测', () => {
    const goal: MetricGoal = { metricId: 'income', period: 'week', target: 120, direction: 'increase' }
    const progress = calculateGoalProgress(
      goal,
      null,
      [{ date: '2026-12-07', value: 105 }, { date: '2026-12-08', value: 110 }],
      '2026-12-08'
    )

    expect(progress).toMatchObject({
      current: 110,
      gap: 10,
      completionPercent: 110 / 120 * 100,
      periodStart: '2026-12-07',
      periodEnd: '2026-12-13'
    })
  })

  it('优先使用现有指标计算结果', () => {
    const goal: MetricGoal = { metricId: 'income', period: 'week', target: 120, direction: 'increase' }
    const progress = calculateGoalProgress(goal, 100, [{ date: '2026-12-08', value: 110 }], '2026-12-08')

    expect(progress).toMatchObject({ current: 100, gap: 20, completionPercent: 100 / 120 * 100 })
  })

  it('成本降低目标用降低差距说明，不计算完成百分比', () => {
    const goal: MetricGoal = { metricId: 'cost', period: 'month', target: 10, direction: 'decrease' }
    const progress = calculateGoalProgress(
      goal,
      12.4,
      [{ date: '2026-12-05', value: 12.4 }],
      '2026-12-06'
    )

    expect(progress.current).toBe(12.4)
    expect(progress.gap).toBeCloseTo(2.4)
    expect(progress.reached).toBe(false)
    expect(progress.completionPercent).toBeNull()
  })

  it('零目标不计算百分比', () => {
    const goal: MetricGoal = { metricId: 'income', period: 'month', target: 0, direction: 'increase' }
    const progress = calculateGoalProgress(goal, 0, [], '2026-12-06')

    expect(progress).toMatchObject({ current: 0, gap: 0, reached: true, completionPercent: null })
  })
})
