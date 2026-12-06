import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import MetricGoalPanel from '../src/features/metric-goals/ui/MetricGoalPanel.vue'

describe('指标目标设置面板', () => {
  it('用累计指标的本期增量建议周/月目标', async () => {
    const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`)
    const daysSinceMonday = (today.getUTCDay() + 6) % 7
    const weekStart = today.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000
    const monthStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)
    const baselineDate = new Date(Math.min(weekStart, monthStart) - 24 * 60 * 60 * 1000)
    const observations = [
      { date: baselineDate.toISOString().slice(0, 10), value: 900 },
      { date: today.toISOString().slice(0, 10), value: 1000 }
    ]
    const panel = mount(MetricGoalPanel, {
      props: {
        metricId: 'revenue',
        metricLabel: '季度收入',
        unit: '$',
        currentValue: 1000,
        observations,
        cumulative: true,
        goals: []
      }
    })
    const target = panel.get<HTMLInputElement>('[data-testid="metric-goal-target"]')

    expect(target.element.value).toBe('110')
    await panel.get<HTMLSelectElement>('[data-testid="metric-goal-period"]').setValue('week')
    expect(target.element.value).toBe('110')
    await panel.get<HTMLSelectElement>('[data-testid="metric-goal-direction"]').setValue('decrease')
    expect(target.element.value).toBe('90')
  })
})
