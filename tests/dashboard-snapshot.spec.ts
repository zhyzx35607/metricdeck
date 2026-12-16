// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  compareDashboardSnapshots,
  createDashboardSnapshot,
  dashboardSnapshotsStorageKey,
  readDashboardSnapshots,
  saveDashboardSnapshot
} from '../src/features/dashboard-snapshot/snapshot'

function createSnapshot(
  dashboardId: string,
  savedAt: string,
  metrics: Array<{ id: string; value: number | null }> = [{ id: 'revenue', value: 100 }]
) {
  return createDashboardSnapshot({
    dashboardId,
    title: '运营看板',
    filters: { startDate: '2026-12-01', endDate: '2026-12-15' },
    metrics: metrics.map(metric => ({
      ...metric,
      label: metric.id,
      unit: '元'
    }))
  }, { now: savedAt })
}

describe('dashboard local snapshots', () => {
  afterEach(() => localStorage.clear())

  it('copies snapshot data and normalizes dashboard identifiers', () => {
    const metrics = [{ id: 'revenue', label: '营收', unit: '元', value: 100 }]
    const filters = { startDate: '2026-12-01', endDate: '2026-12-15' }
    const snapshot = createDashboardSnapshot({
      dashboardId: '  sales  ',
      title: '销售看板',
      filters,
      metrics
    }, { now: '2026-12-16T10:00:00.000Z' })

    filters.startDate = 'changed'
    metrics[0]!.value = 200

    expect(snapshot.dashboardId).toBe('sales')
    expect(snapshot.filters.startDate).toBe('2026-12-01')
    expect(snapshot.metrics[0]?.value).toBe(100)
  })

  it('keeps only the two newest snapshots per dashboard, including same-time saves', () => {
    const first = createSnapshot('sales', '2026-12-16T10:00:00.000Z', [{ id: 'revenue', value: 100 }])
    const second = createSnapshot('sales', '2026-12-16T10:00:00.000Z', [{ id: 'revenue', value: 120 }])
    const third = createSnapshot('sales', '2026-12-16T11:00:00.000Z', [{ id: 'revenue', value: 150 }])

    saveDashboardSnapshot(first)
    expect(saveDashboardSnapshot(second).map(snapshot => snapshot.metrics[0]?.value)).toEqual([120, 100])
    saveDashboardSnapshot(createSnapshot('marketing', '2026-12-16T09:00:00.000Z'))
    saveDashboardSnapshot(third)

    expect(readDashboardSnapshots('sales').map(snapshot => snapshot.metrics[0]?.value)).toEqual([150, 120])
    expect(readDashboardSnapshots('marketing')).toHaveLength(1)
  })

  it('ignores malformed saved data and returns no entries for unavailable storage', () => {
    localStorage.setItem(dashboardSnapshotsStorageKey('sales'), '{invalid json')
    expect(readDashboardSnapshots('sales')).toEqual([])

    localStorage.setItem(dashboardSnapshotsStorageKey('sales'), JSON.stringify([
      createSnapshot('sales', '2026-12-16T10:00:00.000Z'),
      { dashboardId: 'sales', filters: { startDate: 1, endDate: '' }, metrics: [] }
    ]))
    expect(readDashboardSnapshots('sales')).toHaveLength(1)
    expect(readDashboardSnapshots('sales', null)).toEqual([])
  })

  it('compares matching metrics and reports new, missing, and unavailable values', () => {
    const current = createSnapshot('sales', '2026-12-16T11:00:00.000Z', [
      { id: 'revenue', value: 125 },
      { id: 'orders', value: 4 },
      { id: 'conversion', value: null },
      { id: 'refunds', value: 2 }
    ])
    const previous = createSnapshot('sales', '2026-12-16T10:00:00.000Z', [
      { id: 'revenue', value: 100 },
      { id: 'orders', value: 4 },
      { id: 'conversion', value: 3 },
      { id: 'refunds', value: null },
      { id: 'visitors', value: 50 }
    ])

    expect(compareDashboardSnapshots(current, previous)).toEqual([
      { id: 'revenue', label: 'revenue', unit: '元', current: 125, previous: 100, delta: 25, status: 'increased' },
      { id: 'orders', label: 'orders', unit: '元', current: 4, previous: 4, delta: 0, status: 'unchanged' },
      { id: 'conversion', label: 'conversion', unit: '元', current: null, previous: 3, delta: null, status: 'unavailable' },
      { id: 'refunds', label: 'refunds', unit: '元', current: 2, previous: null, delta: null, status: 'unavailable' },
      { id: 'visitors', label: 'visitors', unit: '元', current: null, previous: 50, delta: null, status: 'unavailable' }
    ])

    const withNewMetric = createSnapshot('sales', '2026-12-16T12:00:00.000Z', [
      { id: 'campaign', value: 6 }
    ])
    expect(compareDashboardSnapshots(withNewMetric, previous)[0]).toMatchObject({
      id: 'campaign', current: 6, previous: null, delta: null, status: 'new'
    })
  })
})
