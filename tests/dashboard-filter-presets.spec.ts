import { afterEach, describe, expect, it } from 'vitest'
import type { DashboardFilters } from '../src/features/dashboard-views/views'
import {
  createDashboardFilterPreset,
  dashboardFilterPresetStorageKey,
  deleteDashboardFilterPreset,
  listDashboardFilterPresets,
  renameDashboardFilterPreset
} from '../src/features/dashboard-filter-presets/presets'

const filters: DashboardFilters = {
  dateColumn: 'date',
  selectedMeasures: ['revenue'],
  derivedMeasures: ['margin'],
  metricTargets: { revenue: { value: 500, direction: 'higher', name: 'Revenue target' } },
  chartTypes: { revenue: 'line' },
  aggregation: 'sum',
  period: 30,
  monthlyTarget: {
    metricColumn: 'revenue',
    month: '2026-12',
    dimensionColumn: 'region',
    dimensionValue: 'West',
    targetValue: 800
  }
}

describe('dashboard filter presets', () => {
  afterEach(() => localStorage.clear())

  it('persists presets per source and isolates saved filters from caller mutations', () => {
    const input: DashboardFilters = {
      ...filters,
      selectedMeasures: [...filters.selectedMeasures],
      derivedMeasures: [...filters.derivedMeasures!],
      metricTargets: { revenue: { ...filters.metricTargets!.revenue! } },
      chartTypes: { ...filters.chartTypes! },
      monthlyTarget: { ...filters.monthlyTarget! }
    }
    const created = createDashboardFilterPreset('  sales.csv  ', '  Weekly revenue  ', input, {
      id: 'weekly',
      now: '2026-12-12T00:00:00.000Z'
    })

    expect(created.name).toBe('Weekly revenue')
    expect(created.sourceKey).toBe('sales.csv')
    expect(created.createdAt).toBe('2026-12-12T00:00:00.000Z')

    input.selectedMeasures[0] = 'orders'
    input.derivedMeasures!.push('growth')
    input.metricTargets!.revenue!.value = 900
    input.chartTypes!.revenue = 'bar'
    input.monthlyTarget!.month = '2027-01'

    expect(listDashboardFilterPresets('sales.csv')[0]?.filters).toEqual(filters)
    expect(listDashboardFilterPresets('other.csv')).toEqual([])

    created.filters.selectedMeasures.push('orders')
    created.filters.metricTargets!.revenue!.value = 1000
    created.filters.chartTypes!.revenue = 'bar'
    created.filters.monthlyTarget!.targetValue = 900

    expect(listDashboardFilterPresets('sales.csv')[0]?.filters).toEqual(filters)
    expect(localStorage.getItem(dashboardFilterPresetStorageKey)).toContain('Weekly revenue')
  })

  it('renames and deletes only the matching source and id', () => {
    createDashboardFilterPreset('sales.csv', 'Sales', filters, { id: 'shared-id', now: '2026-12-01' })
    createDashboardFilterPreset('marketing.csv', 'Marketing', filters, { id: 'shared-id', now: '2026-12-02' })

    const renamed = renameDashboardFilterPreset('sales.csv', 'shared-id', '  Sales weekly  ', '2026-12-03')
    expect(renamed?.name).toBe('Sales weekly')
    expect(renamed?.updatedAt).toBe('2026-12-03')
    expect(listDashboardFilterPresets('marketing.csv')[0]?.name).toBe('Marketing')
    expect(deleteDashboardFilterPreset('sales.csv', 'shared-id')).toBe(true)
    expect(deleteDashboardFilterPreset('sales.csv', 'shared-id')).toBe(false)
    expect(listDashboardFilterPresets('sales.csv')).toEqual([])
    expect(listDashboardFilterPresets('marketing.csv')).toHaveLength(1)
  })

  it('rejects invalid filter maps and ignores invalid persisted records when reloading', () => {
    expect(() => createDashboardFilterPreset('sales.csv', 'Bad target', {
      ...filters,
      metricTargets: { revenue: { value: Number.NaN, direction: 'higher', name: 'Bad' } }
    })).toThrow()
    expect(() => createDashboardFilterPreset('sales.csv', 'Bad chart', {
      ...filters,
      chartTypes: { revenue: 'pie' as 'line' }
    })).toThrow()

    const valid = createDashboardFilterPreset('sales.csv', 'Valid', filters, { id: 'valid' })
    const malformed = {
      ...valid,
      id: 'invalid',
      name: 'Invalid target',
      filters: {
        ...valid.filters,
        metricTargets: { revenue: { value: Number.NaN, direction: 'higher', name: 'Bad' } }
      }
    }
    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([valid, malformed]))

    expect(listDashboardFilterPresets('sales.csv').map(preset => preset.id)).toEqual(['valid'])
  })
})
