import { beforeEach, describe, expect, it } from 'vitest'
import { cloneScenarioDataset } from '../src/data/presets'
import { createDashboardShareSnapshot, type DashboardShareSnapshot } from '../src/features/dashboard-share-snapshot/snapshot'
import {
  compareDashboardSnapshots,
  deleteDashboardSnapshotHistory,
  loadDashboardSnapshotHistory,
  saveDashboardSnapshotHistory
} from '../src/features/dashboard-snapshot-history/history'

function createSnapshot(
  id: string,
  metrics: Array<{ id: string; label: string; value: number | null; unit?: string }>,
  now: string
): DashboardShareSnapshot {
  const dataset = cloneScenarioDataset('ai-compute')
  dataset.kpis = metrics.map(metric => ({
    id: metric.id,
    label: metric.label,
    value: metric.value,
    unit: metric.unit ?? '件',
    deltaPercent: 0,
    sparkline: []
  }))

  return createDashboardShareSnapshot({
    dateRange: '近 30 天',
    dataset,
    theme: 'cyber-dark',
    layout: [],
    filters: { selectedMetricIds: metrics.map(metric => metric.id) }
  }, { id, now })
}

describe('dashboard snapshot history', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('stores new snapshots newest first, updates matching IDs, and deletes entries', () => {
    const older = createSnapshot('older', [{ id: 'requests', label: '请求量', value: 10 }], '2026-01-01T00:00:00.000Z')
    const newer = createSnapshot('newer', [{ id: 'requests', label: '请求量', value: 12 }], '2026-01-02T00:00:00.000Z')
    const revisedNewer = createSnapshot('newer', [{ id: 'requests', label: '请求量', value: 14 }], '2026-01-03T00:00:00.000Z')

    saveDashboardSnapshotHistory(older)
    saveDashboardSnapshotHistory(newer)
    const updated = saveDashboardSnapshotHistory(revisedNewer)

    expect(updated.map(snapshot => snapshot.id)).toEqual(['newer', 'older'])
    expect(loadDashboardSnapshotHistory()[0].dataset.kpis[0].value).toBe(14)
    expect(deleteDashboardSnapshotHistory('newer').map(snapshot => snapshot.id)).toEqual(['older'])
    expect(loadDashboardSnapshotHistory().map(snapshot => snapshot.id)).toEqual(['older'])
  })

  it('matches metrics by ID and classifies additions, removals, unchanged values, and changes', () => {
    const previous = createSnapshot('previous', [
      { id: 'stable', label: '原名称', value: 5 },
      { id: 'changed', label: '变化指标', value: 10 },
      { id: 'removed', label: '已移除', value: 3 },
      { id: 'zero-base', label: '零基准', value: 0 },
      { id: 'empty', label: '空值', value: null }
    ], '2026-01-01T00:00:00.000Z')
    const current = createSnapshot('current', [
      { id: 'stable', label: '新名称', value: 5 },
      { id: 'changed', label: '变化指标', value: 15 },
      { id: 'zero-base', label: '零基准', value: 2 },
      { id: 'empty', label: '空值', value: 2 },
      { id: 'added', label: '新增', value: 7 }
    ], '2026-01-02T00:00:00.000Z')

    const changes = compareDashboardSnapshots(previous, current)

    expect(changes.map(change => [change.metricId, change.status])).toEqual([
      ['stable', 'unchanged'],
      ['changed', 'changed'],
      ['removed', 'removed'],
      ['zero-base', 'changed'],
      ['empty', 'changed'],
      ['added', 'added']
    ])
    expect(changes.find(change => change.metricId === 'stable')).toMatchObject({
      label: '新名称', previousValue: 5, currentValue: 5, delta: 0, percentChange: 0
    })
    expect(changes.find(change => change.metricId === 'changed')).toMatchObject({
      previousValue: 10, currentValue: 15, delta: 5, percentChange: 50
    })
    expect(changes.find(change => change.metricId === 'zero-base')).toMatchObject({
      delta: 2, percentChange: null
    })
    expect(changes.find(change => change.metricId === 'empty')).toMatchObject({
      previousValue: null, currentValue: 2, delta: null, percentChange: null
    })
    expect(changes.find(change => change.metricId === 'removed')).toMatchObject({
      previousValue: 3, currentValue: null, delta: null, percentChange: null
    })
  })
})
