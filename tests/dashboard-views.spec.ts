import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/features/csv-scorecards/data'
import {
  applyViewFilters,
  createDashboardView,
  defaultCards,
  deserializeDashboardView,
  duplicateDashboardView,
  serializeDashboardView,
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
        { id: 'revenue', kind: 'kpi' }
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
})
