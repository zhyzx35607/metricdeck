import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/features/csv-scorecards/data'
import { buildDashboardViewHtml } from '../src/features/dashboard-views/export'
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
    expect(html).toContain('revenue contribution by region')
    expect(html).toContain('West')

    const copy = duplicateDashboardView(view, { id: 'weekly-copy', now: '2025-01-13T00:00:00.000Z' })
    expect(copy.name).toBe('Weekly Revenue copy')
    expect(copy.id).not.toBe(view.id)
    expect(copy.cards).toEqual(view.cards)
    expect(copy.createdAt).toBe('2025-01-13T00:00:00.000Z')
    copy.filters.selectedMeasures.pop()
    expect(view.filters.selectedMeasures).toEqual(['revenue', 'orders'])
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
      sourceName: 'Revenue Goals',
      metrics: [{ id: 'derived-revenue-per-order', column: 'Revenue per order', format: 'currency' as const, summary: {
        currentValue: 90,
        previousValue: 85,
        changePercent: 5.9,
        currentLabel: 'Current scenario period',
        previousLabel: 'Previous scenario period',
        trend: [{ label: 'Period 1', value: 85 }, { label: 'Period 2', value: 90 }]
      } }]
    }

    expect(view.cards).toEqual([
      { id: 'derived-revenue-per-order', kind: 'kpi' },
      { id: 'derived-revenue-per-order', kind: 'chart' }
    ])
    expect(deserializeDashboardView(serializeDashboardView(share))).toEqual(share)
    expect(buildDashboardViewHtml(share)).toContain('$90.00')
  })
})
