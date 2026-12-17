import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import AlertFeedTicker from '../src/components/charts/AlertFeedTicker.vue'
import DonutRoseChart from '../src/components/charts/DonutRoseChart.vue'
import KpiTickerCard from '../src/components/charts/KpiTickerCard.vue'
import SparkTrendChart from '../src/components/charts/SparkTrendChart.vue'
import SpatialGridMap from '../src/components/charts/SpatialGridMap.vue'
import { SCENARIO_PRESETS } from '../src/data/presets'

describe('MetricDeck visualization components', () => {
  const sample = SCENARIO_PRESETS['smart-campus']

  it('renders KpiTickerCard with formatted metric and inverse trend badge class', () => {
    const wrapper = mount(KpiTickerCard, {
      props: {
        metric: sample.kpis[1]!, // Net Microgrid Demand (-3.8%, inverseTrend: true => favorable)
        animate: false
      }
    })
    expect(wrapper.get('[data-testid="kpi-display-value"]').text()).toBe('3,420')
    expect(wrapper.get('[data-testid="kpi-delta-badge"]').classes()).toContain('is-favorable')
  })

  it('cancels a pending KPI animation when a date range temporarily has no value', async () => {
    const metric = { ...sample.kpis[0]!, value: 720000, decimals: 0 }
    const wrapper = mount(KpiTickerCard, { props: { metric } })
    const frames = new Map<number, FrameRequestCallback>()
    let nextFrameId = 0
    const cancelFrame = vi.fn((id: number) => frames.delete(id))

    try {
      vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
        const id = ++nextFrameId
        frames.set(id, callback)
        return id
      })
      vi.stubGlobal('cancelAnimationFrame', cancelFrame)

      await wrapper.setProps({ metric: { ...metric, value: 640000 } })
      expect(frames.size).toBe(1)
      const animationFrameId = frames.keys().next().value

      await wrapper.setProps({ metric: { ...metric, value: null } })
      expect(wrapper.get('[data-testid="kpi-display-value"]').text()).toBe('—')
      const pendingFramesAfterMissingValue = frames.size

      await wrapper.setProps({ metric })
      for (const [id, callback] of [...frames]) {
        frames.delete(id)
        callback(performance.now() + 1000)
      }
      await wrapper.vm.$nextTick()

      expect(wrapper.get('[data-testid="kpi-display-value"]').text()).toBe('720,000')
      expect(cancelFrame).toHaveBeenCalledWith(animationFrameId)
      expect(pendingFramesAfterMissingValue).toBe(0)
    } finally {
      wrapper.unmount()
      vi.unstubAllGlobals()
    }
  })

  it('shows each saved week and month goal using the supplied as-of data', () => {
    const wrapper = mount(KpiTickerCard, {
      props: {
        metric: { ...sample.kpis[0]!, value: 80 },
        goalCurrentValue: 80,
        goalAsOfDate: '2026-12-15',
        goals: [
          { metricId: sample.kpis[0]!.id, period: 'month', target: 200, direction: 'increase' },
          { metricId: sample.kpis[0]!.id, period: 'week', target: 100, direction: 'increase' }
        ],
        animate: false
      }
    })

    const summaries = wrapper.findAll('[data-testid="kpi-goal-period-summary"]')
    expect(summaries).toHaveLength(2)
    expect(summaries[0]!.attributes('data-period')).toBe('week')
    expect(summaries[0]!.text()).toContain('本周目标 100')
    expect(summaries[0]!.text()).toContain('还差 20')
    expect(summaries[1]!.attributes('data-period')).toBe('month')
    expect(summaries[1]!.text()).toContain('本月目标 200')
    expect(summaries[1]!.text()).toContain('还差 120')
  })

  it('states unavailable, zero, and decrease goals explicitly', () => {
    const metric = { ...sample.kpis[0]!, value: null }
    const wrapper = mount(KpiTickerCard, {
      props: {
        metric,
        goalCurrentValue: null,
        goalAsOfDate: '2026-12-15',
        goals: [{ metricId: metric.id, period: 'week', target: 0, direction: 'increase' }],
        animate: false
      }
    })
    const unavailable = wrapper.get('[data-testid="kpi-goal-period-summary"]')
    expect(unavailable.text()).toContain('当前 暂无数据')
    expect(unavailable.text()).toContain('暂无本期数据')
    expect(unavailable.text()).toContain('目标为 0')
    expect(unavailable.text()).not.toMatch(/完成\s*\d+%/)

    return wrapper.setProps({
      metric: { ...metric, value: 12 },
      goalCurrentValue: 12,
      goals: [{ metricId: metric.id, period: 'week', target: 10, direction: 'decrease' }]
    }).then(() => {
      const decrease = wrapper.get('[data-testid="kpi-goal-period-summary"]')
      expect(decrease.text()).toContain('越低越好')
      expect(decrease.text()).toContain('超过上限 2')
      expect(decrease.text()).not.toMatch(/完成\s*\d+%/)
    })
  })

  it('renders DonutRoseChart sectors and toggles between Polar Rose and Ring Donut', async () => {
    const wrapper = mount(DonutRoseChart, {
      props: {
        title: sample.roseTitle,
        subtitle: sample.roseSubtitle,
        sectors: sample.roseSectors
      }
    })
    expect(wrapper.findAll('[data-testid="rose-sector-path"]')).toHaveLength(sample.roseSectors.length)
    const toggle = wrapper.get('[data-testid="rose-mode-toggle"]')
    expect(toggle.text()).toContain('极坐标玫瑰图')
    await toggle.trigger('click')
    expect(toggle.text()).toContain('环形图')
  })

  it('renders SparkTrendChart and displays crosshair tooltip on column hover', async () => {
    const wrapper = mount(SparkTrendChart, {
      props: {
        config: sample.trend
      }
    })
    expect(wrapper.find('[data-testid="trend-threshold-line"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="trend-tooltip"]').exists()).toBe(false)

    const hitColumns = wrapper.findAll('[data-testid="trend-hit-column"]')
    await hitColumns[4]!.trigger('mouseenter')
    expect(wrapper.find('[data-testid="trend-tooltip"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="trend-tooltip"]').text()).toContain('12:00')
  })

  it('updates SpatialGridMap drilldown panel when user clicks a different block', async () => {
    const wrapper = mount(SpatialGridMap, {
      props: {
        title: sample.spatialTitle,
        subtitle: sample.spatialSubtitle,
        columns: sample.spatialColumns,
        cells: sample.spatialCells
      }
    })
    const cells = wrapper.findAll('[data-testid="spatial-cell-item"]')
    expect(cells).toHaveLength(sample.spatialCells.length)

    await cells[2]!.trigger('click')
    expect(wrapper.get('[data-testid="spatial-drilldown"]').text()).toContain(
      sample.spatialCells[2]!.name
    )
    expect(wrapper.emitted('cell-select')?.[0]?.[0]).toEqual(sample.spatialCells[2])
  })

  it('filters AlertFeedTicker events by severity tab', async () => {
    const wrapper = mount(AlertFeedTicker, {
      props: {
        title: sample.alertsTitle,
        alerts: sample.alerts
      }
    })
    expect(wrapper.findAll('[data-testid="alert-row-item"]')).toHaveLength(sample.alerts.length)

    await wrapper.get('[data-testid="alert-filter-critical"]').trigger('click')
    const criticalCount = sample.alerts.filter((a) => a.severity === 'critical').length
    expect(wrapper.findAll('[data-testid="alert-row-item"]')).toHaveLength(criticalCount)
  })

  it('updates the scorecard, chart region, and transition explanation when a threshold changes', async () => {
    const wrapper = mount(App, {
      global: {
        stubs: {
          Teleport: true
        }
      }
    })

    const root = wrapper.find('.metricdeck-root')
    expect(root.attributes('data-theme')).toBe('cyber-dark')

    await wrapper.get('[data-testid="threshold-config-toggle"]').trigger('click')
    const warning = wrapper.get('[data-testid="threshold-warning-kpi-occupancy"]')
    await warning.setValue('80')
    expect(wrapper.get('[data-testid="metric-status-kpi-occupancy"]').text()).toBe('警告')
    expect(wrapper.get('[data-testid="metric-alert-summary"]').text()).toContain('1 项指标')
    expect(wrapper.get('[data-testid="metric-alert-chart-region"]').attributes('data-state')).toBe('warning')
    expect(wrapper.get('[data-testid="metric-alert-transition"]').text()).toContain('状态由正常变为警告')

    await warning.setValue('90')
    expect(wrapper.get('[data-testid="metric-status-kpi-occupancy"]').text()).toBe('正常')
    expect(wrapper.get('[data-testid="metric-alert-chart-region"]').attributes('data-state')).toBe('healthy')

    await wrapper.get('[data-testid="topbar-theme-toggle"]').trigger('click')
    expect(root.attributes('data-theme')).toBe('clean-light')

    await wrapper.get('[data-testid="open-studio-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="live-studio-drawer"]').exists()).toBe(true)
  })
})
