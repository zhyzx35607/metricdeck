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

  it('累计指标按周/月周期起点的观测值计算本期增量', () => {
    const observations = [
      { date: '2026-10-01', value: 0 },
      { date: '2026-11-30', value: 640000 },
      { date: '2026-12-07', value: 660000 },
      { date: '2026-12-08', value: 720000 }
    ]
    const weeklyGoal: MetricGoal = { metricId: 'income', period: 'week', target: 100000, direction: 'increase' }
    const monthlyGoal: MetricGoal = { ...weeklyGoal, period: 'month' }

    expect(calculateGoalProgress(weeklyGoal, 720000, observations, '2026-12-08', true)).toMatchObject({
      current: 80000,
      gap: 20000,
      completionPercent: 80,
      periodStart: '2026-12-07'
    })
    expect(calculateGoalProgress(monthlyGoal, 720000, observations, '2026-12-08', true)).toMatchObject({
      current: 80000,
      gap: 20000,
      completionPercent: 80,
      periodStart: '2026-12-01'
    })
  })

  it('季度首周以季度起始零值作为累计基线', () => {
    const goal: MetricGoal = { metricId: 'income', period: 'week', target: 90000, direction: 'increase' }
    const progress = calculateGoalProgress(
      goal,
      80000,
      [{ date: '2026-10-01', value: 0 }, { date: '2026-10-05', value: 80000 }],
      '2026-10-05',
      true
    )

    expect(progress).toMatchObject({ current: 80000, gap: 10000, completionPercent: 80000 / 90000 * 100 })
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
