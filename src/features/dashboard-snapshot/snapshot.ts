export interface DashboardSnapshotFilters {
  startDate: string
  endDate: string
}

export interface DashboardSnapshotMetric {
  id: string
  label: string
  unit: string
  value: number | null
}

export interface DashboardSnapshot {
  dashboardId: string
  title: string
  savedAt: string
  filters: DashboardSnapshotFilters
  metrics: DashboardSnapshotMetric[]
}

export interface DashboardSnapshotDraft {
  dashboardId: string
  title: string
  filters: DashboardSnapshotFilters
  metrics: DashboardSnapshotMetric[]
}

export interface DashboardSnapshotOptions {
  now?: string
}

export type DashboardSnapshotComparisonStatus =
  | 'increased'
  | 'decreased'
  | 'unchanged'
  | 'unavailable'
  | 'new'

export interface DashboardSnapshotMetricComparison {
  id: string
  label: string
  unit: string
  current: number | null
  previous: number | null
  delta: number | null
  status: DashboardSnapshotComparisonStatus
}

const storageKeyPrefix = 'metricdeck:dashboard-snapshots:v1:'
const maxSnapshotCount = 2

export function dashboardSnapshotsStorageKey(dashboardId: string): string {
  return `${storageKeyPrefix}${encodeURIComponent(normalizeDashboardId(dashboardId))}`
}

export function createDashboardSnapshot(
  draft: DashboardSnapshotDraft,
  options: DashboardSnapshotOptions = {}
): DashboardSnapshot {
  const snapshot: DashboardSnapshot = {
    dashboardId: normalizeDashboardId(draft.dashboardId),
    title: draft.title,
    savedAt: options.now ?? new Date().toISOString(),
    filters: { ...draft.filters },
    metrics: draft.metrics.map(metric => ({ ...metric }))
  }

  if (!isDashboardSnapshot(snapshot)) throw new Error('仪表盘快照数据无效。')
  return snapshot
}

export function readDashboardSnapshots(
  dashboardId: string,
  storage: Storage | null = getStorage()
): DashboardSnapshot[] {
  const id = normalizeDashboardId(dashboardId)
  if (!storage) return []

  try {
    const saved: unknown = JSON.parse(storage.getItem(dashboardSnapshotsStorageKey(id)) ?? '[]')
    if (!Array.isArray(saved)) return []
    return saved
      .filter(isDashboardSnapshot)
      .filter(snapshot => snapshot.dashboardId.trim() === id)
      .map(snapshot => ({ ...copySnapshot(snapshot), dashboardId: id }))
      .sort(compareSnapshots)
      .slice(0, maxSnapshotCount)
  } catch {
    return []
  }
}

export function saveDashboardSnapshot(
  snapshot: DashboardSnapshot,
  storage: Storage | null = getStorage()
): DashboardSnapshot[] {
  if (!isDashboardSnapshot(snapshot)) throw new Error('仪表盘快照数据无效。')
  if (!storage) throw new Error('浏览器存储不可用。')

  const savedSnapshot = {
    ...copySnapshot(snapshot),
    dashboardId: normalizeDashboardId(snapshot.dashboardId)
  }
  const snapshots = [
    savedSnapshot,
    ...readDashboardSnapshots(savedSnapshot.dashboardId, storage)
  ].sort(compareSnapshots).slice(0, maxSnapshotCount)

  storage.setItem(
    dashboardSnapshotsStorageKey(savedSnapshot.dashboardId),
    JSON.stringify(snapshots)
  )
  return snapshots.map(copySnapshot)
}

export function compareDashboardSnapshots(
  current: DashboardSnapshot,
  previous: DashboardSnapshot
): DashboardSnapshotMetricComparison[] {
  const previousMetrics = new Map(previous.metrics.map(metric => [metric.id, metric]))
  const currentMetricIds = new Set(current.metrics.map(metric => metric.id))
  const comparisons = current.metrics.map(metric => {
    const previousMetric = previousMetrics.get(metric.id)
    return compareMetric(metric, previousMetric)
  })

  for (const metric of previous.metrics) {
    if (!currentMetricIds.has(metric.id)) comparisons.push(compareMetric(undefined, metric))
  }

  return comparisons
}

function compareMetric(
  current: DashboardSnapshotMetric | undefined,
  previous: DashboardSnapshotMetric | undefined
): DashboardSnapshotMetricComparison {
  const currentValue = current?.value ?? null
  const previousValue = previous?.value ?? null
  const base = {
    id: current?.id ?? previous!.id,
    label: current?.label ?? previous!.label,
    unit: current?.unit ?? previous!.unit,
    current: currentValue,
    previous: previousValue
  }

  if (!previous) return { ...base, delta: null, status: 'new' }
  if (!current || current.value === null || previous.value === null) {
    return { ...base, delta: null, status: 'unavailable' }
  }

  const delta = current.value - previous.value
  return {
    ...base,
    delta,
    status: delta > 0 ? 'increased' : delta < 0 ? 'decreased' : 'unchanged'
  }
}

function getStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

function isDashboardSnapshot(value: unknown): value is DashboardSnapshot {
  if (!isRecord(value) || typeof value.dashboardId !== 'string' || !value.dashboardId.trim() ||
    typeof value.title !== 'string' || typeof value.savedAt !== 'string' ||
    !Number.isFinite(Date.parse(value.savedAt)) || !isRecord(value.filters) ||
    typeof value.filters.startDate !== 'string' || typeof value.filters.endDate !== 'string' ||
    !Array.isArray(value.metrics)) return false

  return value.metrics.every(isDashboardSnapshotMetric)
}

function isDashboardSnapshotMetric(value: unknown): value is DashboardSnapshotMetric {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.label === 'string' && typeof value.unit === 'string' &&
    (value.value === null || (typeof value.value === 'number' && Number.isFinite(value.value)))
}

function copySnapshot(snapshot: DashboardSnapshot): DashboardSnapshot {
  return {
    ...snapshot,
    filters: { ...snapshot.filters },
    metrics: snapshot.metrics.map(metric => ({ ...metric }))
  }
}

function compareSnapshots(left: DashboardSnapshot, right: DashboardSnapshot): number {
  return Date.parse(right.savedAt) - Date.parse(left.savedAt)
}

function normalizeDashboardId(dashboardId: string): string {
  const normalized = dashboardId.trim()
  if (!normalized) throw new Error('仪表盘标识不能为空。')
  return normalized
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
