import { describe, expect, it } from 'vitest'
import { calculateGoalLineProgress } from '../src/features/chart-goal-lines/goalLines'

describe('趋势图目标线进度', () => {
  it('按目标方向判断未达标、刚好达标和超过目标', () => {
    expect(calculateGoalLineProgress(100, [80], 'higher')).toMatchObject({ current: 80, gap: -20, status: 'missed' })
    expect(calculateGoalLineProgress(100, [100], 'higher')).toMatchObject({ current: 100, gap: 0, status: 'at' })
    expect(calculateGoalLineProgress(100, [120], 'higher')).toMatchObject({ current: 120, gap: 20, status: 'met' })
    expect(calculateGoalLineProgress(100, [80], 'lower')).toMatchObject({ current: 80, gap: -20, status: 'met' })
  })

  it('跳过末尾空观测并在没有有效数据时返回未知状态', () => {
    expect(calculateGoalLineProgress(100, [90, null, undefined], 'higher')).toMatchObject({ current: 90, gap: -10, status: 'missed' })
    expect(calculateGoalLineProgress(100, [null, undefined], 'higher')).toMatchObject({ current: null, gap: null, status: null })
  })
})
