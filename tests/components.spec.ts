import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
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
    expect(toggle.text()).toContain('Polar Rose')
    await toggle.trigger('click')
    expect(toggle.text()).toContain('Ring Donut')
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
    expect(wrapper.get('[data-testid="metric-status-kpi-occupancy"]').text()).toBe('WARNING')
    expect(wrapper.get('[data-testid="metric-alert-summary"]').text()).toContain('1 metric')
    expect(wrapper.get('[data-testid="metric-alert-chart-region"]').attributes('data-state')).toBe('warning')
    expect(wrapper.get('[data-testid="metric-alert-transition"]').text()).toContain('changed HEALTHY → WARNING')

    await warning.setValue('90')
    expect(wrapper.get('[data-testid="metric-status-kpi-occupancy"]').text()).toBe('HEALTHY')
    expect(wrapper.get('[data-testid="metric-alert-chart-region"]').attributes('data-state')).toBe('healthy')

    await wrapper.get('[data-testid="topbar-theme-toggle"]').trigger('click')
    expect(root.attributes('data-theme')).toBe('clean-light')

    await wrapper.get('[data-testid="open-studio-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="live-studio-drawer"]').exists()).toBe(true)
  })
})
