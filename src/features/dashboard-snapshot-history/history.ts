import {
  isDashboardShareSnapshot,
  type DashboardShareSnapshot
} from '../dashboard-share-snapshot/snapshot'
import type { KpiMetric } from '../../types/dashboard'

const historyStorageKey = 'metricdeck.dashboard-snapshot-history.v1'

export type DashboardSnapshotMetricChangeStatus = 'added' | 'removed' | 'unchanged' | 'changed'

export interface DashboardSnapshotMetricChange {
  metricId: string
  label: string
  unit: string
  status: DashboardSnapshotMetricChangeStatus
  previousValue: number | null
  currentValue: number | null
  delta: number | null
  percentChange: number | null
}

/** Load valid dashboard snapshots saved in this browser, newest first. */
export function loadDashboardSnapshotHistory(): DashboardShareSnapshot[] {
  try {
    const storage = globalThis.localStorage
    if (!storage) return []

    const stored: unknown = JSON.parse(storage.getItem(historyStorageKey) ?? '[]')
    if (!Array.isArray(stored)) return []
    return stored.filter(isDashboardShareSnapshot)
  } catch {
    return []
  }
}

/** Save a new history entry or replace an entry with the same snapshot ID. */
export function saveDashboardSnapshotHistory(snapshot: DashboardShareSnapshot): DashboardShareSnapshot[] {
  if (!isDashboardShareSnapshot(snapshot)) throw new TypeError('无效的仪表盘快照')

  const snapshots = [snapshot, ...loadDashboardSnapshotHistory().filter(item => item.id !== snapshot.id)]
  const storage = globalThis.localStorage
  if (!storage) throw new Error('当前环境不支持本地快照存储')
  storage.setItem(historyStorageKey, JSON.stringify(snapshots))
  return snapshots
}

/** Remove a saved entry while retaining the order of the remaining history. */
export function deleteDashboardSnapshotHistory(id: string): DashboardShareSnapshot[] {
  const snapshots = loadDashboardSnapshotHistory().filter(snapshot => snapshot.id !== id)
  const storage = globalThis.localStorage
  if (!storage) throw new Error('当前环境不支持本地快照存储')
  storage.setItem(historyStorageKey, JSON.stringify(snapshots))
  return snapshots
}

/** Compare the latest metric values in two frozen snapshots by metric ID. */
export function compareDashboardSnapshots(
  previous: DashboardShareSnapshot,
  current: DashboardShareSnapshot
): DashboardSnapshotMetricChange[] {
  const previousMetrics = firstMetricById(previous.dataset.kpis)
  const currentMetrics = firstMetricById(current.dataset.kpis)
  const metricIds = [...previousMetrics.keys(), ...[...currentMetrics.keys()].filter(id => !previousMetrics.has(id))]

  return metricIds.map(metricId => {
    const previousMetric = previousMetrics.get(metricId)
    const currentMetric = currentMetrics.get(metricId)
    const previousValue = previousMetric ? finiteValue(previousMetric.value) : null
    const currentValue = currentMetric ? finiteValue(currentMetric.value) : null
    const delta = previousMetric && currentMetric && previousValue !== null && currentValue !== null
      ? currentValue - previousValue
      : null

    return {
      metricId,
      label: currentMetric?.label ?? previousMetric?.label ?? metricId,
      unit: currentMetric?.unit ?? previousMetric?.unit ?? '',
      status: metricStatus(previousMetric, currentMetric, previousValue, currentValue),
      previousValue,
      currentValue,
      delta,
      percentChange: delta === null || previousValue === 0 ? null : (delta / previousValue) * 100
    }
  })
}

function firstMetricById(metrics: KpiMetric[]): Map<string, KpiMetric> {
  const result = new Map<string, KpiMetric>()
  for (const metric of metrics) {
    if (!result.has(metric.id)) result.set(metric.id, metric)
  }
  return result
}

function finiteValue(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function metricStatus(
  previousMetric: KpiMetric | undefined,
  currentMetric: KpiMetric | undefined,
  previousValue: number | null,
  currentValue: number | null
): DashboardSnapshotMetricChangeStatus {
  if (!previousMetric) return 'added'
  if (!currentMetric) return 'removed'
  return previousValue === currentValue ? 'unchanged' : 'changed'
}
