import type { DashboardDataset, ThemeMode } from '../../types/dashboard'
import { parseLayout, type LayoutCard } from '../../utils/layout'

export const dashboardShareSnapshotStorageKey = 'metricdeck.dashboard-share-snapshots.v1'
const revokedSnapshotStorageKey = 'metricdeck.dashboard-share-snapshot-revoked.v1'
const snapshotFragmentKey = 'dashboard-share'

export interface DashboardShareFilters {
  /** Metric IDs included in the current dashboard view. */
  selectedMetricIds: string[]
  /** An optional focused trend metric, when the trend has been narrowed to one series. */
  focusedTrendMetricId?: string
  /** An optional event used to narrow the trend to its date window. */
  focusedBusinessEventId?: string
}

export interface DashboardShareSnapshot {
  version: 1
  id: string
  title: string
  generatedAt: string
  dateRange: string
  dataset: DashboardDataset
  theme: ThemeMode
  layout: LayoutCard[]
  filters: DashboardShareFilters
}

export interface DashboardShareSnapshotDraft {
  title?: string
  dateRange: string
  dataset: DashboardDataset
  theme: ThemeMode
  layout: LayoutCard[]
  filters?: Partial<DashboardShareFilters>
}

export interface DashboardShareSnapshotOptions {
  id?: string
  now?: string
}

export function createDashboardShareSnapshot(
  draft: DashboardShareSnapshotDraft,
  options: DashboardShareSnapshotOptions = {}
): DashboardShareSnapshot {
  const dataset = clone(draft.dataset)
  const metricIds = draft.filters?.selectedMetricIds ?? dataset.kpis.map(metric => metric.id)
  return {
    version: 1,
    id: options.id ?? makeId(),
    title: draft.title?.trim() || dataset.title,
    generatedAt: options.now ?? new Date().toISOString(),
    dateRange: draft.dateRange,
    dataset,
    theme: draft.theme,
    layout: parseLayout(draft.layout),
    filters: {
      selectedMetricIds: [...new Set(metricIds)],
      ...(draft.filters?.focusedTrendMetricId ? { focusedTrendMetricId: draft.filters.focusedTrendMetricId } : {}),
      ...(draft.filters?.focusedBusinessEventId ? { focusedBusinessEventId: draft.filters.focusedBusinessEventId } : {})
    }
  }
}

export function duplicateDashboardShareSnapshot(
  snapshot: DashboardShareSnapshot,
  options: DashboardShareSnapshotOptions = {}
): DashboardShareSnapshot {
  return {
    ...clone(snapshot),
    id: options.id ?? makeId(),
    generatedAt: options.now ?? new Date().toISOString()
  }
}

/** Store or replace a publisher's local copy of a snapshot. */
export function saveDashboardShareSnapshot(snapshot: DashboardShareSnapshot): void {
  const snapshots = loadDashboardShareSnapshots().filter(item => item.id !== snapshot.id)
  snapshots.unshift(clone(snapshot))
  localStorage.setItem(dashboardShareSnapshotStorageKey, JSON.stringify(snapshots))
}

export function loadDashboardShareSnapshots(): DashboardShareSnapshot[] {
  try {
    const raw = localStorage.getItem(dashboardShareSnapshotStorageKey)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.flatMap(item => isDashboardShareSnapshot(item) ? [item] : []) : []
  } catch {
    return []
  }
}

/** Revoke a locally published snapshot and mark its ID as revoked in this browser. */
export function revokeDashboardShareSnapshot(id: string): void {
  const snapshots = loadDashboardShareSnapshots().filter(item => item.id !== id)
  localStorage.setItem(dashboardShareSnapshotStorageKey, JSON.stringify(snapshots))
  const revoked = readRevokedSnapshotIds()
  if (!revoked.includes(id)) revoked.push(id)
  localStorage.setItem(revokedSnapshotStorageKey, JSON.stringify(revoked))
}

export function serializeDashboardShareSnapshot(snapshot: DashboardShareSnapshot): string {
  return `#${snapshotFragmentKey}=${encodeURIComponent(JSON.stringify(snapshot))}`
}

export function deserializeDashboardShareSnapshot(value: string): DashboardShareSnapshot | null {
  try {
    const hash = value.includes('#') ? value.slice(value.indexOf('#') + 1) : value
    const entry = hash.split('&').find(part => part.startsWith(`${snapshotFragmentKey}=`))
    if (!entry) return null
    const parsed: unknown = JSON.parse(decodeURIComponent(entry.slice(snapshotFragmentKey.length + 1)))
    if (!isDashboardShareSnapshot(parsed) || isSnapshotRevokedHere(parsed.id)) return null
    return parsed
  } catch {
    return null
  }
}

export function isDashboardShareSnapshot(value: unknown): value is DashboardShareSnapshot {
  if (!isRecord(value) || value.version !== 1) return false
  if (typeof value.id !== 'string' || !value.id || typeof value.title !== 'string' ||
    typeof value.generatedAt !== 'string' || !Number.isFinite(Date.parse(value.generatedAt)) ||
    typeof value.dateRange !== 'string' || !isTheme(value.theme) || !isRecord(value.dataset) ||
    !Array.isArray(value.layout) || !isRecord(value.filters)) return false

  const filters = value.filters
  if (!isRecord(filters) || !Array.isArray(filters.selectedMetricIds) ||
    !filters.selectedMetricIds.every(item => typeof item === 'string') ||
    (filters.focusedTrendMetricId !== undefined && typeof filters.focusedTrendMetricId !== 'string') ||
    (filters.focusedBusinessEventId !== undefined && typeof filters.focusedBusinessEventId !== 'string')) return false

  const dataset = value.dataset
  if (typeof dataset.id !== 'string' || typeof dataset.title !== 'string' ||
    !Array.isArray(dataset.kpis) || !dataset.kpis.every(metric => isRecord(metric) && typeof metric.id === 'string') ||
    !isRecord(dataset.trend) || !Array.isArray(dataset.trend.points) ||
    !isRecord(dataset.businessEvents) && dataset.businessEvents !== undefined) return false

  try {
    parseLayout(value.layout)
    return true
  } catch {
    return false
  }
}

function isSnapshotRevokedHere(id: string): boolean {
  return readRevokedSnapshotIds().includes(id)
}

function readRevokedSnapshotIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(revokedSnapshotStorageKey) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function isTheme(value: unknown): value is ThemeMode {
  return value === 'cyber-dark' || value === 'clean-light' || value === 'emerald-ops' || value === 'amber-industrial'
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `share-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}
