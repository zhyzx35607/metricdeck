import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import DashboardPeriodComparison from '../src/features/period-comparison/DashboardPeriodComparison.vue'
import type { KpiMetric } from '../src/types/dashboard'

const november = { startDate: '2026-11-01', endDate: '2026-11-30' }

function makeMetric(id: string, observations: KpiMetric['observations']): KpiMetric {
  return { id, label: id, value: 999, unit: '', aggregation: 'sum', deltaPercent: 0, sparkline: [], observations }
}

const revenue = makeMetric('revenue', [
  { date: '2026-10-01', value: 10 },
  { date: '2026-10-31', value: 20 },
  { date: '2026-11-01', value: 15 },
  { date: '2026-11-30', value: 45 },
  { date: '2026-12-01', value: 25 },
  { date: '2026-12-14', value: 65 }
])

function mountComparison(metrics: KpiMetric[], currentRange = november) {
  return mount(DashboardPeriodComparison, {
    props: { dashboardId: 'revenue-example', metrics, currentRange }
  })
}

function expectPreviousRange(panel: ReturnType<typeof mountComparison>, startDate: string, endDate: string) {
  expect(panel.get<HTMLInputElement>('[data-testid="dashboard-period-previous-start"]').element.value).toBe(startDate)
  expect(panel.get<HTMLInputElement>('[data-testid="dashboard-period-previous-end"]').element.value).toBe(endDate)
}

describe('看板周期对比', () => {
  it('完整自然月默认对比前一自然月', () => {
    const panel = mountComparison([revenue])

    expectPreviousRange(panel, '2026-10-01', '2026-10-31')
    const row = panel.get('[data-testid="dashboard-period-comparison-metric-revenue"]')
    expect(row.get('[data-testid="current-value"]').text()).toBe('60')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('30')
    expect(row.get('[data-testid="difference"]').text()).toBe('+30')
    expect(row.get('[data-testid="percent-change"]').text()).toBe('+100%')
  })

  it('自定义本期使用等长上期，本期变更后清除手动上期', async () => {
    const panel = mountComparison([revenue], { startDate: '2026-12-01', endDate: '2026-12-14' })
    const row = panel.get('[data-testid="dashboard-period-comparison-metric-revenue"]')

    expectPreviousRange(panel, '2026-11-17', '2026-11-30')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('45')

    await panel.get('[data-testid="dashboard-period-previous-start"]').setValue('2026-10-01')
    await panel.get('[data-testid="dashboard-period-previous-end"]').setValue('2026-10-31')
    expectPreviousRange(panel, '2026-10-01', '2026-10-31')
    expect(row.get('[data-testid="current-value"]').text()).toBe('90')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('30')
    expect(panel.emitted('update:currentRange')).toBeUndefined()

    const currentRange = { startDate: '2026-12-01', endDate: '2026-12-13' }
    await panel.get('[data-testid="dashboard-period-current-end"]').setValue(currentRange.endDate)
    expect(panel.emitted('update:currentRange')).toEqual([[currentRange]])
    await panel.setProps({ currentRange })

    expectPreviousRange(panel, '2026-11-18', '2026-11-30')
    expect(row.get('[data-testid="current-value"]').text()).toBe('25')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('45')
  })

  it('区分上期数据缺失和实际为零', () => {
    const panel = mountComparison([
      makeMetric('missing', [{ date: '2026-10-31', value: null }, { date: '2026-11-30', value: 8 }]),
      makeMetric('zero', [{ date: '2026-10-31', value: 0 }, { date: '2026-11-30', value: 8 }])
    ])

    const missing = panel.get('[data-testid="dashboard-period-comparison-metric-missing"]')
    expect(missing.get('[data-testid="previous-value"]').text()).toBe('暂无数据')
    expect(missing.get('[data-testid="difference"]').text()).toBe('—')
    expect(missing.get('[data-testid="percent-change"]').text()).toBe('—')
    expect(missing.get('[data-testid="comparison-status"]').text()).toContain('上期暂无数据')

    const zero = panel.get('[data-testid="dashboard-period-comparison-metric-zero"]')
    expect(zero.get('[data-testid="previous-value"]').text()).toBe('0')
    expect(zero.get('[data-testid="difference"]').text()).toBe('+8')
    expect(zero.get('[data-testid="percent-change"]').text()).toBe('—')
    expect(zero.get('[data-testid="comparison-status"]').text()).toContain('上期数值为 0')
  })

  it('累计指标用每期开始前的最新快照计算增量', () => {
    const cumulative: KpiMetric = {
      ...makeMetric('cumulative', [
        { date: '2026-09-30', value: 80 },
        { date: '2026-10-01', value: 100 },
        { date: '2026-10-31', value: 120 },
        { date: '2026-11-01', value: 130 },
        { date: '2026-11-30', value: 180 }
      ]),
      cumulative: true
    }
    const panel = mountComparison([cumulative])

    const row = panel.get('[data-testid="dashboard-period-comparison-metric-cumulative"]')
    expect(row.get('[data-testid="current-value"]').text()).toBe('60')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('40')
    expect(row.get('[data-testid="difference"]').text()).toBe('+20')
    expect(row.get('[data-testid="percent-change"]').text()).toBe('+50%')
  })
})
