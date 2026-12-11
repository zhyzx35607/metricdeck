import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import SparkTrendChart from '../src/components/charts/SparkTrendChart.vue'
import KpiTickerCard from '../src/components/charts/KpiTickerCard.vue'
import { cloneScenarioDataset } from '../src/data/presets'
import {
  calculateGoalLineProgress,
  getMetricTrendGoal,
  loadTrendGoalConfigs,
  saveTrendGoalConfigs,
  trendGoalStorageKey
} from '../src/features/chart-goal-lines/goalLines'

describe('趋势图目标线进度', () => {
  it('按目标方向判断未达标、刚好达标和超过目标', () => {
    expect(calculateGoalLineProgress(100, [80], 'higher')).toMatchObject({ current: 80, gap: -20, status: 'missed' })
    expect(calculateGoalLineProgress(100, [100], 'higher')).toMatchObject({ current: 100, gap: 0, status: 'at' })
    expect(calculateGoalLineProgress(100, [120], 'higher')).toMatchObject({ current: 120, gap: 20, status: 'met' })
    expect(calculateGoalLineProgress(100, [80], 'lower')).toMatchObject({ current: 80, gap: -20, status: 'met' })
  })

  it('跳过末尾无效观测并在没有有效数据时返回未知状态', () => {
    expect(calculateGoalLineProgress(100, [90, null, undefined, NaN, Infinity], 'higher')).toMatchObject({ current: 90, gap: -10, status: 'missed' })
    expect(calculateGoalLineProgress(100, [null, undefined, NaN, Infinity], 'higher')).toMatchObject({ current: null, gap: null, status: null })
  })

  it('零目标按绝对差额和方向判断，不产生完成百分比', () => {
    expect(calculateGoalLineProgress(0, [-5], 'higher')).toEqual({ current: -5, target: 0, gap: -5, status: 'missed' })
    expect(calculateGoalLineProgress(0, [-5], 'lower')).toEqual({ current: -5, target: 0, gap: -5, status: 'met' })
    expect(calculateGoalLineProgress(0, [0], 'lower')).toEqual({ current: 0, target: 0, gap: 0, status: 'at' })
  })

  it('保存标线名称，兼容旧目标并保留清除标记', () => {
    const values = new Map<string, string>()
    const storage = {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => values.set(key, value)
    }
    const goals = {
      finance: { value: 100, series: 'primary' as const, direction: 'higher' as const, name: '季度目标' },
      legacy: { value: 0, series: 'secondary' as const, direction: 'lower' as const },
      'smart-campus': null
    }

    expect(saveTrendGoalConfigs(goals, storage)).toBe(true)
    expect(values.has(trendGoalStorageKey)).toBe(true)
    expect(loadTrendGoalConfigs(storage)).toEqual(goals)
  })

  it('仅将趋势目标关联至名称与单位都相同的指标卡，并使用趋势值', () => {
    const dataset = cloneScenarioDataset('finance')
    dataset.trend.goalLine = { value: 100, series: 'secondary', direction: 'lower' }
    dataset.trend.points = [{ timestamp: '2026-12-01', primary: 90, secondary: 80 }]
    expect(getMetricTrendGoal(dataset.trend, dataset.kpis[1]!)).toMatchObject({ progress: { current: 80, gap: -20, status: 'met' } })
    expect(getMetricTrendGoal(dataset.trend, dataset.kpis[0]!)).toBeNull()
    expect(getMetricTrendGoal(dataset.trend, { label: dataset.trend.secondaryLabel, unit: '%' })).toBeNull()
  })

  it('指标卡展示最新有效趋势值、差额、零目标与暂无数据', async () => {
    const metric = cloneScenarioDataset('finance').kpis[0]!
    const config = { value: 100, series: 'primary' as const, direction: 'higher' as const, name: '订单目标' }
    const wrapper = mount(KpiTickerCard, { props: {
      metric,
      animate: false,
      trendGoal: { config, progress: calculateGoalLineProgress(100, [90, null, NaN], 'higher') }
    } })
    const summary = wrapper.get('[data-testid="kpi-trend-goal-summary"]')
    expect(summary.attributes('data-status')).toBe('missed')
    expect(summary.text()).toContain('订单目标 100 orders/s')
    expect(summary.text()).toContain('最新有效值 90 orders/s')
    expect(summary.text()).toContain('距离目标还差 10 orders/s')

    await wrapper.setProps({ trendGoal: { config: { ...config, value: 0 }, progress: calculateGoalLineProgress(0, [0], 'higher') } })
    expect(summary.text()).toContain('正好达到目标')
    expect(summary.text()).toContain('目标为 0')
    expect(summary.text()).not.toContain('%')
    await wrapper.setProps({ trendGoal: { config, progress: calculateGoalLineProgress(100, [], 'higher') } })
    expect(summary.attributes('data-status')).toBe('unavailable')
    expect(summary.text()).toContain('暂无可用数据')
    expect(summary.text()).toContain('暂不计算差额')
    wrapper.unmount()
  })

  it('表单保存命名目标并在 SVG、零目标提示和无数据状态中使用', async () => {
    const config = cloneScenarioDataset('smart-campus').trend
    const wrapper = mount(SparkTrendChart, { props: { config } })
    await wrapper.get('[data-testid="trend-goal-name"]').setValue('  零排放目标  ')
    await wrapper.get('[data-testid="trend-goal-value"]').setValue('0')
    await wrapper.get('[data-testid="trend-goal-direction"]').setValue('lower')
    await wrapper.get('form').trigger('submit')
    const goal = { value: 0, series: 'primary' as const, direction: 'lower' as const, name: '零排放目标' }
    expect(wrapper.emitted('save-goal')).toEqual([[goal]])

    await wrapper.setProps({ config: { ...config, goalLine: goal, points: [{ timestamp: '2026-12-01', primary: -5, secondary: 1 }] } })
    expect(wrapper.get('[data-testid="trend-goal-line"]').text()).toContain('零排放目标 0')
    const status = wrapper.get('[data-testid="trend-goal-status"]')
    expect(status.attributes('data-status')).toBe('met')
    expect(status.text()).toContain('最新有效值 -5')
    expect(status.text()).toContain('低于目标 5')
    expect(wrapper.get('[data-testid="trend-goal-zero-note"]').text()).toContain('不计算完成百分比')
    expect(status.text()).not.toContain('%')

    await wrapper.setProps({ config: { ...config, goalLine: { value: 0, series: 'primary', direction: 'lower' }, points: [] } })
    expect(wrapper.get<HTMLInputElement>('[data-testid="trend-goal-name"]').element.value).toBe('目标线')
    expect(wrapper.get('[data-testid="trend-goal-status"]').text()).toContain('暂无可用数据')
    expect(wrapper.get('[data-testid="trend-goal-status"]').text()).toContain('暂不计算差额')
    expect(wrapper.find('[data-testid="trend-goal-line"]').exists()).toBe(false)
    wrapper.unmount()
  })
})
