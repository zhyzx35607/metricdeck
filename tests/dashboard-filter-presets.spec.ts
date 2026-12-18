import { afterEach, describe, expect, it, vi } from 'vitest'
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
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })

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

  it('migrates legacy content-fingerprinted source keys to filename keys', () => {
    const legacy = {
      ...createDashboardFilterPreset('sales.csv', 'Legacy', filters, { id: 'legacy', now: '2026-12-10' }),
      sourceKey: 'sales.csv:1a2b3c4d'
    }
    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([legacy]))

    expect(listDashboardFilterPresets('sales.csv')).toEqual([{ ...legacy, sourceKey: 'sales.csv' }])
    expect(JSON.parse(localStorage.getItem(dashboardFilterPresetStorageKey) ?? '[]')).toEqual([
      { ...legacy, sourceKey: 'sales.csv', sourceKeyFormat: 'filename' }
    ])
    expect(listDashboardFilterPresets('sales.csv:1a2b3c4d')).toEqual([])
  })

  it('merges every valid legacy preset with current filename presets without changing other sources', () => {
    const current = createDashboardFilterPreset('sales.csv', 'Current', filters, { id: 'current' })
    const firstLegacy = { ...current, id: 'first-legacy', sourceKey: 'sales.csv:f' }
    const secondLegacy = { ...current, id: 'second-legacy', sourceKey: 'sales.csv:ABCD1234' }
    const unrelated = { ...current, sourceKey: 'marketing.csv:1234abcd' }
    const invalid = { ...current, id: 'invalid', filters: { ...filters, period: 14 } }
    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([
      { ...current, sourceKeyFormat: 'filename' },
      firstLegacy,
      invalid,
      unrelated,
      secondLegacy,
      null
    ]))
    const write = vi.spyOn(Storage.prototype, 'setItem')
    const expected = [
      current,
      { ...firstLegacy, sourceKey: 'sales.csv' },
      { ...secondLegacy, sourceKey: 'sales.csv' }
    ]

    expect(listDashboardFilterPresets('sales.csv')).toEqual(expected)
    expect(JSON.parse(localStorage.getItem(dashboardFilterPresetStorageKey) ?? '[]')).toEqual([
      { ...current, sourceKeyFormat: 'filename' },
      { ...firstLegacy, sourceKey: 'sales.csv', sourceKeyFormat: 'filename' },
      unrelated,
      { ...secondLegacy, sourceKey: 'sales.csv', sourceKeyFormat: 'filename' }
    ])
    expect(write).toHaveBeenCalledTimes(1)
    expect(listDashboardFilterPresets('sales.csv')).toEqual(expected)
    expect(write).toHaveBeenCalledTimes(1)
    expect(listDashboardFilterPresets('marketing.csv')).toEqual([
      { ...unrelated, sourceKey: 'marketing.csv' }
    ])
  })

  it('migrates legacy presets before renaming them', () => {
    const legacy = {
      ...createDashboardFilterPreset('sales.csv', 'Legacy', filters, { id: 'legacy-rename', now: '2026-12-10' }),
      sourceKey: 'sales.csv:1a2b3c4d'
    }
    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([legacy]))

    expect(renameDashboardFilterPreset('sales.csv', 'legacy-rename', 'Renamed', '2026-12-11')).toEqual({
      ...legacy,
      name: 'Renamed',
      sourceKey: 'sales.csv',
      updatedAt: '2026-12-11'
    })
    expect(listDashboardFilterPresets('sales.csv').map(preset => preset.name)).toEqual(['Renamed'])
  })

  it('migrates legacy presets before deleting them', () => {
    const legacy = {
      ...createDashboardFilterPreset('sales.csv', 'Legacy', filters, { id: 'legacy-delete', now: '2026-12-10' }),
      sourceKey: 'sales.csv:1a2b3c4d'
    }
    const unrelated = createDashboardFilterPreset('marketing.csv', 'Marketing', filters, { id: 'unrelated' })
    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([legacy, unrelated]))

    expect(deleteDashboardFilterPreset('sales.csv', 'legacy-delete')).toBe(true)
    expect(JSON.parse(localStorage.getItem(dashboardFilterPresetStorageKey) ?? '[]')).toEqual([unrelated])
  })

  it('preserves a legitimate source filename ending in a colon and hex suffix', () => {
    const sourceKey = 'sales.csv:1a2b3c4d'
    const preset = createDashboardFilterPreset(sourceKey, 'Literal filename', filters, { id: 'literal-name' })

    expect(listDashboardFilterPresets(sourceKey)).toEqual([preset])
    expect(listDashboardFilterPresets('sales.csv')).toEqual([])
    expect(renameDashboardFilterPreset('sales.csv', preset.id, 'Wrong source')).toBeNull()
    expect(deleteDashboardFilterPreset('sales.csv', preset.id)).toBe(false)

    createDashboardFilterPreset('sales.csv', 'Base filename', filters, { id: preset.id })
    expect(renameDashboardFilterPreset('sales.csv', preset.id, 'Updated base')?.name).toBe('Updated base')
    expect(deleteDashboardFilterPreset('sales.csv', preset.id)).toBe(true)
    expect(listDashboardFilterPresets(sourceKey)).toEqual([preset])
    expect(JSON.parse(localStorage.getItem(dashboardFilterPresetStorageKey) ?? '[]')).toEqual([
      { ...preset, sourceKeyFormat: 'filename' }
    ])
  })

  it('marks an unversioned exact filename before a shorter filename can claim it', () => {
    const sourceKey = 'sales.csv:1a2b3c4d'
    const preset = createDashboardFilterPreset(sourceKey, 'Literal filename', filters, { id: 'literal-name' })
    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([preset]))

    expect(listDashboardFilterPresets(sourceKey)).toEqual([preset])
    expect(listDashboardFilterPresets('sales.csv')).toEqual([])
    expect(listDashboardFilterPresets(sourceKey)).toEqual([preset])
  })

  it('does not migrate another source while saving or migrating the current source', () => {
    const sales = {
      ...createDashboardFilterPreset('sales.csv', 'Sales legacy', filters, { id: 'sales' }),
      sourceKey: 'sales.csv:1234abcd'
    }
    const marketing = { ...sales, id: 'marketing', sourceKey: 'marketing.csv:abcd1234' }
    const similar = { ...sales, id: 'similar', sourceKey: 'sales.csv.backup:abcd1234' }
    const nonFingerprint = { ...sales, id: 'not-a-fingerprint', sourceKey: 'sales.csv:report' }
    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([sales, marketing, similar, nonFingerprint]))

    createDashboardFilterPreset('other.csv', 'Other', filters, { id: 'other' })
    expect(listDashboardFilterPresets('sales.csv').map(preset => preset.id)).toEqual(['sales'])
    expect(JSON.parse(localStorage.getItem(dashboardFilterPresetStorageKey) ?? '[]')).toEqual(
      expect.arrayContaining([marketing, similar, nonFingerprint])
    )
    expect(listDashboardFilterPresets('marketing.csv')).toEqual([{ ...marketing, sourceKey: 'marketing.csv' }])
    expect(listDashboardFilterPresets('sales.csv.backup')).toEqual([{ ...similar, sourceKey: 'sales.csv.backup' }])
  })

  it('keeps migrated presets available when local storage rejects the migration write', () => {
    const legacy = {
      ...createDashboardFilterPreset('sales.csv', 'Legacy', filters, { id: 'legacy', now: '2026-12-10' }),
      sourceKey: 'sales.csv:1a2b3c4d'
    }
    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([legacy]))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage unavailable')
    })

    expect(listDashboardFilterPresets('sales.csv')).toEqual([{ ...legacy, sourceKey: 'sales.csv' }])
  })

  it('persists only supported filter fields rather than arbitrary data from the caller', () => {
    const input = {
      ...filters,
      rawRows: [{ secret: 'raw-row-secret' }],
      apiKey: 'filter-secret',
      metricTargets: {
        revenue: { ...filters.metricTargets!.revenue!, apiKey: 'metric-target-secret' }
      },
      monthlyTarget: { ...filters.monthlyTarget!, apiKey: 'monthly-target-secret' }
    }
    const preset = createDashboardFilterPreset('sales.csv', 'Filters only', input, { id: 'filters-only' })

    expect(preset.filters).toEqual(filters)
    expect(JSON.parse(localStorage.getItem(dashboardFilterPresetStorageKey) ?? '[]')).toEqual([
      { ...preset, sourceKeyFormat: 'filename' }
    ])
    expect(localStorage.getItem(dashboardFilterPresetStorageKey)).not.toContain('secret')
  })

  it('strips unsupported record and filter fields when migrating or resaving stored presets', () => {
    const preset = createDashboardFilterPreset('sales.csv', 'Legacy', filters, { id: 'legacy' })
    const stored = {
      ...preset,
      sourceKey: 'sales.csv:1234abcd',
      rawRows: [{ secret: 'record-secret' }],
      filters: {
        ...filters,
        apiKey: 'filter-secret',
        monthlyTarget: { ...filters.monthlyTarget!, apiKey: 'monthly-target-secret' }
      }
    }
    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([stored]))

    expect(listDashboardFilterPresets('sales.csv')).toEqual([preset])
    expect(JSON.parse(localStorage.getItem(dashboardFilterPresetStorageKey) ?? '[]')).toEqual([
      { ...preset, sourceKeyFormat: 'filename' }
    ])

    localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify([{ ...stored, sourceKeyFormat: 'filename' }]))
    expect(renameDashboardFilterPreset(stored.sourceKey, stored.id, 'Renamed')?.filters).toEqual(filters)
    expect(localStorage.getItem(dashboardFilterPresetStorageKey)).not.toContain('secret')
  })

  it('returns an empty list for unreadable storage and never overwrites it during a failed mutation', () => {
    createDashboardFilterPreset('marketing.csv', 'Keep me', filters, { id: 'keep' })
    const saved = localStorage.getItem(dashboardFilterPresetStorageKey)
    const read = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('Storage unavailable')
    })
    const write = vi.spyOn(Storage.prototype, 'setItem')

    expect(listDashboardFilterPresets('sales.csv')).toEqual([])
    expect(() => createDashboardFilterPreset('sales.csv', 'New', filters)).toThrow('Storage unavailable')
    expect(() => renameDashboardFilterPreset('marketing.csv', 'keep', 'Renamed')).toThrow('Storage unavailable')
    expect(() => deleteDashboardFilterPreset('marketing.csv', 'keep')).toThrow('Storage unavailable')
    expect(write).not.toHaveBeenCalled()

    read.mockRestore()
    expect(localStorage.getItem(dashboardFilterPresetStorageKey)).toBe(saved)
  })

  it('reports failed storage writes without changing the saved presets', () => {
    const preset = createDashboardFilterPreset('sales.csv', 'Keep me', filters, { id: 'keep' })
    const saved = localStorage.getItem(dashboardFilterPresetStorageKey)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('Storage full')
    })

    expect(() => createDashboardFilterPreset('sales.csv', 'New', filters)).toThrow('Storage full')
    expect(() => renameDashboardFilterPreset('sales.csv', preset.id, 'Renamed')).toThrow('Storage full')
    expect(() => deleteDashboardFilterPreset('sales.csv', preset.id)).toThrow('Storage full')
    expect(localStorage.getItem(dashboardFilterPresetStorageKey)).toBe(saved)
    expect(listDashboardFilterPresets('sales.csv')).toEqual([preset])
  })

  it.each(['{invalid JSON', 'null', '{}', '[null, 1, "preset"]'])('ignores malformed storage: %s', stored => {
    localStorage.setItem(dashboardFilterPresetStorageKey, stored)

    expect(listDashboardFilterPresets('sales.csv')).toEqual([])
  })

  it.each(['{invalid JSON', 'null', '{}'])('never overwrites malformed storage during a failed mutation: %s', stored => {
    localStorage.setItem(dashboardFilterPresetStorageKey, stored)
    const write = vi.spyOn(Storage.prototype, 'setItem')

    expect(() => createDashboardFilterPreset('sales.csv', 'New', filters)).toThrow()
    expect(() => renameDashboardFilterPreset('sales.csv', 'existing', 'Renamed')).toThrow()
    expect(() => deleteDashboardFilterPreset('sales.csv', 'existing')).toThrow()
    expect(write).not.toHaveBeenCalled()
    expect(localStorage.getItem(dashboardFilterPresetStorageKey)).toBe(stored)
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
