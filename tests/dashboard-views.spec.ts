import { describe, expect, it } from 'vitest'
import { numericValue, parseCsv } from '../src/features/csv-scorecards/data'
import { buildDashboardViewHtml } from '../src/features/dashboard-views/export'
import type { MetricTarget } from '../src/features/metric-targets/targets'
import {
  applyViewFilters,
  createDashboardView,
  defaultCards,
  deserializeDashboardView,
  duplicateDashboardView,
  serializeDashboardView,
  syncDashboardCards,
  type DashboardFilters
} from '../src/features/dashboard-views/views'

const filters: DashboardFilters = {
  dateColumn: 'date',
  selectedMeasures: ['revenue', 'orders'],
  aggregation: 'sum',
  period: 7
}

describe('dashboard views', () => {
  it('applies saved date, measure, aggregation, and period filters to CSV data', () => {
    const table = parseCsv([
      'date,revenue,orders',
      '2025-01-01,100,1',
      '2025-01-05,200,2',
      '2025-01-10,500,4',
      '2025-01-11,700,5'
    ].join('\n'))

    const metrics = applyViewFilters(table, filters)

    expect(metrics.map(metric => metric.column)).toEqual(['revenue', 'orders'])
    expect(metrics[0]?.summary.currentValue).toBe(1400)
    expect(metrics[0]?.summary.previousValue).toBe(100)
    expect(metrics[1]?.summary.currentValue).toBe(11)
  })

  it('round trips a shareable view and duplicates the saved state independently', () => {
    const view = createDashboardView({
      name: 'Weekly Revenue',
      filters,
      annotations: ['Review the January spike.'],
      cards: [
        { id: 'orders', kind: 'chart' },
        { id: 'revenue', kind: 'kpi' },
        {
          id: 'segment-change:revenue:region:2025-01:2024-12',
          kind: 'segment-change',
          analysis: {
            measureColumn: 'revenue',
            dateColumn: 'date',
            dimension: 'region',
            currentPeriod: '2025-01',
            previousPeriod: '2024-12',
            currentTotal: 1200,
            previousTotal: 300,
            totalChange: 900,
            segments: [{ value: 'West', currentValue: 800, previousValue: 100, change: 700, contributionPercent: 77.8 }]
          }
        }
      ]
    }, { id: 'weekly', now: '2025-01-12T00:00:00.000Z' })
    const share = {
      view,
      sourceName: 'weekly metrics.csv',
      metrics: [{ column: 'revenue', summary: {
        currentValue: 1200,
        previousValue: 300,
        changePercent: 300,
        currentLabel: 'Current 7 days',
        previousLabel: 'Previous 7 days',
        trend: [{ label: 'Jan 10', value: 500 }, { label: 'Jan 11', value: 700 }]
      } }]
    }

    expect(deserializeDashboardView(`https://metricdeck.example/${serializeDashboardView(share)}`)).toEqual(share)
    expect(deserializeDashboardView('#dashboard-view=not-json')).toBeNull()
    const html = buildDashboardViewHtml(share)
    expect(html).toContain('revenue · region')
    expect(html).toContain('revenue按region拆解变化')
    expect(html).toContain('West')

    const copy = duplicateDashboardView(view, { id: 'weekly-copy', now: '2025-01-13T00:00:00.000Z' })
    expect(copy.name).toBe('Weekly Revenue copy')
    expect(copy.id).not.toBe(view.id)
    expect(copy.cards).toEqual(view.cards)
    expect(copy.createdAt).toBe('2025-01-13T00:00:00.000Z')
    copy.filters.selectedMeasures.pop()
    expect(view.filters.selectedMeasures).toEqual(['revenue', 'orders'])
  })

  it('保存分享目标配置，创建和复制视图时独立保留零目标', () => {
    const target: MetricTarget = { value: 0, direction: 'lower', name: '  ' }
    const view = createDashboardView({
      name: '缺陷率目标',
      filters: { ...filters, metricTargets: { revenue: target } }
    }, { id: 'target-view' })
    target.value = 10
    expect(view.filters.metricTargets?.revenue).toEqual({ value: 0, direction: 'lower', name: '目标线' })

    const share = { view, sourceName: '实际指标.csv', metrics: [] }
    expect(deserializeDashboardView(serializeDashboardView(share))).toEqual(share)
    const copy = duplicateDashboardView(view, { id: 'target-copy' })
    copy.filters.metricTargets!.revenue!.value = -5
    expect(view.filters.metricTargets?.revenue?.value).toBe(0)

    const invalidShare = {
      ...share,
      view: { ...view, filters: { ...view.filters, metricTargets: { revenue: { ...target, value: Number.NaN } } } }
    }
    expect(deserializeDashboardView(serializeDashboardView(invalidShare))).toBeNull()
  })

  it.each(['line', 'bar'] as const)('在 %s HTML 导出中显示目标线，并以最新有效值而非周期汇总判断差额', chartType => {
    const table = parseCsv('date,revenue\n2026-02-01,1000\n2026-02-02,200\n2026-02-03,')
    const view = createDashboardView({
      name: '真实收入目标',
      filters: {
        ...filters,
        selectedMeasures: ['revenue'],
        metricTargets: { revenue: { value: 500, direction: 'higher', name: '<script>收入底线</script>' } },
        chartTypes: { revenue: chartType }
      }
    })
    const metrics = applyViewFilters(table, view.filters).map(metric => ({ ...metric, chartTrend: table.rows.map(row => ({
      date: row.date!, value: numericValue(row.revenue!), movingAverage: null, daysIncluded: 1
    })) }))
    const share = { view, sourceName: 'revenue.csv', metrics }

    expect(deserializeDashboardView(serializeDashboardView(share))).toEqual(share)
    const html = buildDashboardViewHtml(share)
    expect(metrics[0]?.summary.currentValue).toBe(1200)
    expect(html).toContain('metric-target-missed')
    expect(html).toContain('最新有效值 200')
    expect(html).toContain('还差 300')
    expect(html).toContain('&lt;script&gt;收入底线&lt;/script&gt;')
    expect(html).not.toContain('<script>收入底线</script>')
    expect(html).toContain(chartType === 'bar' ? '<rect class="metric-bar"' : '<path class="line" d="M')
    const targetY = Number(html.match(/<line class="metric-target-line" x1="30" y1="([\d.]+)"/)?.[1])
    expect(targetY).toBeGreaterThan(40)
    expect(targetY).toBeLessThan(176)
    expect(html).not.toMatch(/NaN|Infinity|undefined/)
  })

  it('HTML 导出对零目标明确显示持平，并在空趋势时保留目标且不误判达标', () => {
    const table = parseCsv('date,revenue\n2026-02-01,10\n2026-02-02,0')
    const view = createDashboardView({
      name: '零缺陷',
      filters: { ...filters, selectedMeasures: ['revenue'], metricTargets: { revenue: { value: 0, direction: 'lower', name: '缺陷上限' } } }
    })
    const metrics = applyViewFilters(table, view.filters)
    const share = { view, sourceName: 'defects.csv', metrics }
    const html = buildDashboardViewHtml(share)
    expect(html).toContain('刚好达标')
    expect(html).toContain('最新有效值 0')
    expect(html).toContain('与目标持平')
    expect(html).toContain('零目标按差额判断')

    for (const chartTrend of [[], [{ date: '2026-02-02', value: null, movingAverage: null, daysIncluded: 0 }]]) {
      const emptyHtml = buildDashboardViewHtml({ ...share, metrics: metrics.map(metric => ({ ...metric, chartTrend })) })
      expect(emptyHtml).toContain('metric-target-unavailable')
      expect(emptyHtml).toContain('暂无有效数据')
      expect(emptyHtml).toContain('<line class="metric-target-line"')
      expect(emptyHtml).not.toMatch(/刚好达标|NaN|Infinity|undefined/)
    }
  })

  it('starts with a KPI and trend card for every selected measure', () => {
    expect(defaultCards(['revenue'])).toEqual([
      { id: 'revenue', kind: 'kpi' },
      { id: 'revenue', kind: 'chart' }
    ])
  })

  it('keeps saved card order while syncing cards to selected measures', () => {
    const cards = [
      { id: 'orders', kind: 'chart' as const },
      { id: 'revenue', kind: 'kpi' as const },
      { id: 'orders', kind: 'kpi' as const }
    ]

    expect(syncDashboardCards(cards, ['orders', 'active_subscribers'])).toEqual([
      { id: 'orders', kind: 'chart' },
      { id: 'orders', kind: 'kpi' },
      { id: 'active_subscribers', kind: 'kpi' },
      { id: 'active_subscribers', kind: 'chart' }
    ])
  })

  it('saves selected derived metrics as formatted scorecard and chart cards', () => {
    const view = createDashboardView({
      name: 'Revenue efficiency',
      filters: { ...filters, selectedMeasures: [], derivedMeasures: ['derived-revenue-per-order'] }
    }, { id: 'derived-view', now: '2025-01-12T00:00:00.000Z' })
    const share = {
      view,
      sourceName: '收入与成本目标',
      metrics: [{ id: 'derived-revenue-per-order', column: 'Revenue per order', format: 'currency' as const, summary: {
        currentValue: 90,
        previousValue: 85,
        changePercent: 5.9,
        currentLabel: '当前场景周期',
        previousLabel: '上一场景周期',
        trend: [{ label: '第 1 期', value: 85 }, { label: '第 2 期', value: 90 }]
      } }]
    }

    expect(view.cards).toEqual([
      { id: 'derived-revenue-per-order', kind: 'kpi' },
      { id: 'derived-revenue-per-order', kind: 'chart' }
    ])
    expect(deserializeDashboardView(serializeDashboardView(share))).toEqual(share)
    expect(buildDashboardViewHtml(share)).toContain('90.00')
  })
})
