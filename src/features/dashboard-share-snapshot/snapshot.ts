import type { DashboardDataset, ThemeMode } from '../../types/dashboard'
import { parseLayout, type LayoutCard } from '../../utils/layout'

export interface DashboardShareFilters {
  /** Metric IDs included in the current dashboard view. */
  selectedMetricIds: string[]
  /** Date window used to calculate derived metrics on the dashboard. */
  derivedDateRange?: { startDate: string; endDate: string }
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
  refreshStatus?: DashboardShareRefreshStatus
  dateRange: string
  dataset: DashboardDataset
  theme: ThemeMode
  layout: LayoutCard[]
  filters: DashboardShareFilters
}

export type DashboardShareRefreshStatus = 'static' | 'connecting' | 'live' | 'fallback' | 'stopped'

export interface DashboardShareSnapshotDraft {
  title?: string
  dateRange: string
  refreshStatus?: DashboardShareRefreshStatus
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
    refreshStatus: draft.refreshStatus ?? 'static',
    dateRange: draft.dateRange,
    dataset,
    theme: draft.theme,
    layout: parseLayout(draft.layout),
    filters: {
      selectedMetricIds: [...new Set(metricIds)],
      ...(draft.filters?.derivedDateRange ? { derivedDateRange: { ...draft.filters.derivedDateRange } } : {}),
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

export function isDashboardShareSnapshot(value: unknown): value is DashboardShareSnapshot {
  if (!isRecord(value) || value.version !== 1) return false
  if (typeof value.id !== 'string' || !value.id || typeof value.title !== 'string' ||
    typeof value.generatedAt !== 'string' || !Number.isFinite(Date.parse(value.generatedAt)) ||
    (value.refreshStatus !== undefined && !isRefreshStatus(value.refreshStatus)) ||
    typeof value.dateRange !== 'string' || !isTheme(value.theme) || !isRecord(value.dataset) ||
    !Array.isArray(value.layout) || !isRecord(value.filters)) return false

  const filters = value.filters
  if (!isRecord(filters) || !Array.isArray(filters.selectedMetricIds) ||
    !filters.selectedMetricIds.every(item => typeof item === 'string') ||
    (filters.derivedDateRange !== undefined && (!isRecord(filters.derivedDateRange) ||
      typeof filters.derivedDateRange.startDate !== 'string' || typeof filters.derivedDateRange.endDate !== 'string')) ||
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

function isRefreshStatus(value: unknown): value is DashboardShareRefreshStatus {
  return value === 'static' || value === 'connecting' || value === 'live' || value === 'fallback' || value === 'stopped'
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
