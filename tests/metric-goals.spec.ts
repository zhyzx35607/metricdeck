import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  calculateGoalProgress,
  loadMetricGoals,
  removeMetricGoal,
  saveMetricGoal,
  type MetricGoal
} from '../src/features/metric-goals/data/goal'

const metricGoalStorageKey = 'metricdeck.metric-goals.v1'

afterEach(() => {
  localStorage.clear()
  vi.restoreAllMocks()
})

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

  it('没有日期历史时保留显式指标值兼容', () => {
    const goal: MetricGoal = { metricId: 'income', period: 'week', target: 120, direction: 'increase' }
    const progress = calculateGoalProgress(goal, 100, [], '2026-12-08')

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

  it('提高型目标超额时保留超过 100% 的完成比例', () => {
    const goal: MetricGoal = { metricId: 'orders', period: 'week', target: 100, direction: 'increase' }
    const progress = calculateGoalProgress(goal, 150, [], '2026-12-08')

    expect(progress).toMatchObject({ current: 150, gap: -50, reached: true, completionPercent: 150 })
  })

  it('降低型目标按上限差值判断，零上限不套用提高型比例', () => {
    const goal: MetricGoal = { metricId: 'defect-rate', period: 'month', target: 0, direction: 'decrease' }
    const progress = calculateGoalProgress(goal, 2.5, [], '2026-12-08')

    expect(progress).toMatchObject({ current: 2.5, gap: 2.5, reached: false, completionPercent: null })
  })

  it('缺少有效观测时保留无数据状态，并忽略截止日期之后的值', () => {
    const goal: MetricGoal = { metricId: 'income', period: 'week', target: 100, direction: 'increase' }
    const noData = calculateGoalProgress(goal, null, [{ date: '2026-12-08', value: Number.NaN }], '2026-12-08')
    const asOfDateOnly = calculateGoalProgress(
      goal,
      null,
      [{ date: '2026-12-08', value: 80 }, { date: '2026-12-09', value: 110 }],
      '2026-12-08'
    )

    expect(noData).toMatchObject({ current: null, reached: false, completionPercent: null })
    expect(asOfDateOnly).toMatchObject({ current: 80, reached: false, gap: 20 })
  })

  it('历史序列缺少本期有效值时不采用过期实时值', () => {
    const goal: MetricGoal = { metricId: 'income', period: 'week', target: 100, direction: 'increase' }
    const progress = calculateGoalProgress(
      goal,
      150,
      [{ date: '2026-11-30', value: 80 }, { date: '2026-12-08', value: null }],
      '2026-12-08'
    )

    expect(progress).toMatchObject({ current: null, reached: false, completionPercent: null })
  })

  it('累计降低目标在本期缺失时不因零目标误判达标', () => {
    const goal: MetricGoal = { metricId: 'income', period: 'week', target: 0, direction: 'decrease' }
    const progress = calculateGoalProgress(
      goal,
      640000,
      [{ date: '2026-11-30', value: 640000 }],
      '2026-12-08',
      true
    )

    expect(progress).toMatchObject({ current: null, gap: 0, reached: false, completionPercent: null })
  })
})

describe('指标目标持久化', () => {
  it('分别保存同一指标的周/月目标，更新单个周期并支持按周期或指标清除', () => {
    const monthlyGoal: MetricGoal = {
      metricId: 'income', period: 'month', target: 900, direction: 'increase', aggregation: 'sum'
    }
    const weeklyGoal: MetricGoal = {
      metricId: 'income', period: 'week', target: 200, direction: 'increase', aggregation: 'sum'
    }
    const otherMetricGoal: MetricGoal = {
      metricId: 'defect-rate', period: 'month', target: 2, direction: 'decrease', aggregation: 'average'
    }

    saveMetricGoal(monthlyGoal)
    saveMetricGoal(weeklyGoal)
    saveMetricGoal({ ...weeklyGoal, target: 250 })

    expect(loadMetricGoals()).toEqual([monthlyGoal, { ...weeklyGoal, target: 250 }])

    removeMetricGoal('income', 'month')
    expect(loadMetricGoals()).toEqual([{ ...weeklyGoal, target: 250 }])

    saveMetricGoal(monthlyGoal)
    saveMetricGoal(otherMetricGoal)
    removeMetricGoal('income')

    expect(loadMetricGoals()).toEqual([otherMetricGoal])
  })

  it('为旧目标补全周期和方向默认值，并忽略无效记录', () => {
    localStorage.setItem(metricGoalStorageKey, JSON.stringify([
      { metricId: 'income', target: 100 },
      { metricId: 'invalid-enums', period: 'quarter', target: 200, direction: 'sideways', aggregation: 'invalid' },
      { metricId: 'invalid-target', period: 'month', target: '200', direction: 'increase' },
      null
    ]))

    expect(loadMetricGoals()).toEqual([
      { metricId: 'income', period: 'month', target: 100, direction: 'increase' },
      { metricId: 'invalid-enums', period: 'month', target: 200, direction: 'increase' }
    ])

    localStorage.setItem(metricGoalStorageKey, '{invalid JSON')
    expect(loadMetricGoals()).toEqual([])
  })

  it('忽略无效目标并在浏览器存储写入失败时维持页面可用', () => {
    const validGoal: MetricGoal = { metricId: 'income', period: 'week', target: 200, direction: 'increase' }
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage unavailable')
    })

    expect(() => saveMetricGoal({ ...validGoal, target: Number.NaN })).not.toThrow()
    expect(() => saveMetricGoal({ ...validGoal, aggregation: 'invalid' as MetricGoal['aggregation'] })).not.toThrow()
    expect(setItem).not.toHaveBeenCalled()
    expect(() => saveMetricGoal(validGoal)).not.toThrow()
    expect(setItem).toHaveBeenCalledOnce()
  })
})
