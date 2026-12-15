import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MetricGoalPanel from '../src/features/metric-goals/ui/MetricGoalPanel.vue'

describe('指标目标设置面板', () => {
  it('尚未设置目标时明确标记建议值为待保存预览', async () => {
    const panel = mount(MetricGoalPanel, {
      props: {
        metricId: 'revenue',
        metricLabel: '收入',
        unit: '$',
        currentValue: 120,
        observations: [],
        goals: []
      }
    })

    expect(panel.get('[data-testid="metric-goal-status"]').text()).toBe('尚未设置本月目标')
    expect(panel.get('[data-testid="metric-goal-preview"]').text()).toContain('以下为目标预览')
    expect(panel.get('[data-testid="metric-goal-status"]').attributes('data-reached')).toBeUndefined()
    expect(panel.find('[data-testid="metric-goal-save-feedback"]').exists()).toBe(false)

    await panel.get('[data-testid="metric-goal-target"]').setValue('100')
    expect(panel.get('[data-testid="metric-goal-status"]').text()).toBe('尚未设置本月目标')
    expect(panel.get('[data-testid="metric-goal-gap"]').attributes('data-reached')).toBeUndefined()

    await panel.get('[data-testid="metric-goal-period"]').setValue('week')
    expect(panel.get('[data-testid="metric-goal-status"]').text()).toBe('尚未设置本周目标')
  })

  it('保存后接收父级确认，再显示保存成功与目标进度', async () => {
    const panel = mount(MetricGoalPanel, {
      props: {
        metricId: 'revenue',
        metricLabel: '收入',
        unit: '$',
        currentValue: 120,
        observations: [],
        goals: []
      }
    })

    await panel.get('[data-testid="metric-goal-target"]').setValue('100')
    await panel.get('form').trigger('submit')
    expect(panel.emitted('save')).toEqual([[{
      metricId: 'revenue', period: 'month', target: 100, direction: 'increase'
    }]])
    expect(panel.find('[data-testid="metric-goal-save-feedback"]').exists()).toBe(false)
    expect(panel.get('[data-testid="metric-goal-status"]').text()).toBe('尚未设置本月目标')

    await panel.setProps({
      goals: [{ metricId: 'revenue', period: 'month', target: 100, direction: 'increase' }]
    })
    expect(panel.get('[data-testid="metric-goal-save-feedback"]').text()).toBe('本月目标已保存。')
    expect(panel.find('[data-testid="metric-goal-preview"]').exists()).toBe(false)
    expect(panel.get('[data-testid="metric-goal-status"]').text()).toBe('已达成目标')

    await panel.get('[data-testid="metric-goal-target"]').setValue('200')
    expect(panel.find('[data-testid="metric-goal-save-feedback"]').exists()).toBe(false)
    expect(panel.get('[data-testid="metric-goal-preview"]').text()).toContain('修改尚未保存')
    expect(panel.get('[data-testid="metric-goal-status"]').text()).toBe('目标预览，保存后生效')
    expect(panel.get('[data-testid="metric-goal-status"]').attributes('data-reached')).toBeUndefined()
  })

  it('已设置但缺少观测时保留无数据中文状态', () => {
    const panel = mount(MetricGoalPanel, {
      props: {
        metricId: 'revenue',
        metricLabel: '收入',
        unit: '$',
        currentValue: null,
        observations: [],
        goals: [{ metricId: 'revenue', period: 'month', target: 0, direction: 'increase' }]
      }
    })

    expect(panel.get('[data-testid="metric-goal-status"]').text()).toBe('暂无数据，无法判断目标状态')
    expect(panel.get('[data-testid="metric-goal-gap"]').text()).toContain('暂无本期数据')
    expect(panel.find('[data-testid="metric-goal-preview"]').exists()).toBe(false)
  })

  it('用累计指标的本期增量建议周/月目标', async () => {
    const asOfDate = '2026-12-12'
    const observations = [
      { date: '2026-11-30', value: 900 },
      { date: asOfDate, value: 1000 }
    ]
    const panel = mount(MetricGoalPanel, {
      props: {
        metricId: 'revenue',
        metricLabel: '季度收入',
        unit: '$',
        currentValue: 1000,
        observations,
        cumulative: true,
        asOfDate,
        goals: []
      }
    })
    const target = panel.get<HTMLInputElement>('[data-testid="metric-goal-target"]')

    expect(target.element.value).toBe('110')
    expect(panel.get('[data-testid="metric-goal-cutoff"]').text()).toBe('当前值统计截至：2026-12-12')
    await panel.get<HTMLSelectElement>('[data-testid="metric-goal-period"]').setValue('week')
    expect(target.element.value).toBe('110')
    await panel.get<HTMLSelectElement>('[data-testid="metric-goal-direction"]').setValue('decrease')
    expect(target.element.value).toBe('90')
  })

  it('显示达成状态，并清除选中周期的目标', async () => {
    const panel = mount(MetricGoalPanel, {
      props: {
        metricId: 'revenue',
        metricLabel: '收入',
        unit: '$',
        currentValue: 120,
        observations: [],
        asOfDate: '2026-12-12',
        clearable: true,
        goals: [{ metricId: 'revenue', period: 'month', target: 100, direction: 'increase' }]
      }
    })

    expect(panel.get('[data-testid="metric-goal-status"]').text()).toBe('已达成目标')
    await panel.get('[data-testid="metric-goal-clear"]').trigger('click')
    expect(panel.emitted('remove')).toEqual([['month']])
  })

  it('拒绝空值和非有限目标值', async () => {
    const panel = mount(MetricGoalPanel, {
      props: {
        metricId: 'revenue',
        metricLabel: '收入',
        unit: '$',
        currentValue: 120,
        observations: [],
        goals: []
      }
    })
    const target = panel.get<HTMLInputElement>('[data-testid="metric-goal-target"]')
    const save = panel.get<HTMLButtonElement>('[data-testid="metric-goal-save"]')

    await target.setValue('')
    expect(panel.get('[data-testid="metric-goal-target-error"]').text()).toBe('目标值必须是有效数字。')
    expect(save.element.disabled).toBe(true)
    await panel.get('form').trigger('submit')
    expect(panel.emitted('save')).toBeUndefined()

    await panel.setProps({
      goals: [{ metricId: 'revenue', period: 'month', target: Number.POSITIVE_INFINITY, direction: 'increase' }]
    })
    expect(panel.get('[data-testid="metric-goal-target-error"]').text()).toBe('目标值必须是有效数字。')
    expect(save.element.disabled).toBe(true)
    await panel.get('form').trigger('submit')
    expect(panel.emitted('save')).toBeUndefined()
  })
})
