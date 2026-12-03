import {
  summarizeMetric,
  type Aggregation,
  type CsvTable,
  type MetricSummary,
  type ReportingPeriod
} from '../csv-scorecards/data'
import type { SnapshotMetric } from '../csv-scorecards/snapshot'

export interface DashboardFilters {
  dateColumn: string
  selectedMeasures: string[]
  aggregation: Aggregation
  period: ReportingPeriod
}

export interface DashboardCard {
  id: string
  kind: 'kpi' | 'chart'
}

export interface DashboardView {
  id: string
  name: string
  filters: DashboardFilters
  cards: DashboardCard[]
  annotations: string[]
  createdAt: string
  updatedAt: string
}

export interface DashboardShare {
  view: DashboardView
  sourceName: string
  metrics: SnapshotMetric[]
}

export interface DashboardViewDraft {
  name: string
  filters: DashboardFilters
  cards?: DashboardCard[]
  annotations?: string[]
}

export interface DashboardViewOptions {
  id?: string
  now?: string
}

export function createDashboardView(
  draft: DashboardViewDraft,
  options: DashboardViewOptions = {}
): DashboardView {
  const now = options.now ?? new Date().toISOString()
  return {
    id: options.id ?? makeId(),
    name: draft.name.trim() || 'Untitled view',
    filters: copyFilters(draft.filters),
    cards: copyCards(draft.cards ?? defaultCards(draft.filters.selectedMeasures)),
    annotations: [...(draft.annotations ?? [])],
    createdAt: now,
    updatedAt: now
  }
}

export function duplicateDashboardView(
  view: DashboardView,
  options: DashboardViewOptions & { name?: string } = {}
): DashboardView {
  const now = options.now ?? new Date().toISOString()
  return {
    ...view,
    id: options.id ?? makeId(),
    name: options.name?.trim() || `${view.name} copy`,
    filters: copyFilters(view.filters),
    cards: copyCards(view.cards),
    annotations: [...view.annotations],
    createdAt: now,
    updatedAt: now
  }
}

export function defaultCards(measures: string[]): DashboardCard[] {
  return measures.flatMap(id => [
    { id, kind: 'kpi' as const },
    { id, kind: 'chart' as const }
  ])
}

export function applyViewFilters(table: CsvTable, filters: DashboardFilters): SnapshotMetric[] {
  return filters.selectedMeasures.flatMap(column => {
    const summary = summarizeMetric(table, filters.dateColumn, column, filters.aggregation, filters.period)
    return summary ? [{ column, summary }] : []
  })
}

export function serializeDashboardView(share: DashboardShare): string {
  return `#dashboard-view=${encodeURIComponent(JSON.stringify(share))}`
}

export function deserializeDashboardView(value: string): DashboardShare | null {
  try {
    const hash = value.includes('#') ? value.slice(value.indexOf('#') + 1) : value
    const entry = hash.split('&').find(part => part.startsWith('dashboard-view='))
    const encoded = entry ? entry.slice('dashboard-view='.length) : hash
    const decoded = decodeURIComponent(encoded)
    const parsed: unknown = JSON.parse(decoded)
    return isDashboardShare(parsed) ? parsed : null
  } catch {
    return null
  }
}

function copyFilters(filters: DashboardFilters): DashboardFilters {
  return {
    dateColumn: filters.dateColumn,
    selectedMeasures: [...filters.selectedMeasures],
    aggregation: filters.aggregation,
    period: filters.period
  }
}

function copyCards(cards: DashboardCard[]): DashboardCard[] {
  return cards.map(card => ({ ...card }))
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `view-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function isDashboardShare(value: unknown): value is DashboardShare {
  if (!isRecord(value) || !isRecord(value.view)) return false
  const view = value.view
  if (view.version !== undefined && view.version !== 1) return false
  if (typeof view.id !== 'string' || typeof view.name !== 'string') return false
  if (typeof view.createdAt !== 'string' || typeof view.updatedAt !== 'string') return false
  if (!isFilters(view.filters) || !Array.isArray(view.cards) || !view.cards.every(isCard)) return false
  if (!Array.isArray(view.annotations) || !view.annotations.every(item => typeof item === 'string')) return false
  return typeof value.sourceName === 'string' && Array.isArray(value.metrics) && value.metrics.every(isSnapshotMetric)
}

function isFilters(value: unknown): value is DashboardFilters {
  if (!isRecord(value)) return false
  return typeof value.dateColumn === 'string' &&
    Array.isArray(value.selectedMeasures) && value.selectedMeasures.every(item => typeof item === 'string') &&
    (value.aggregation === 'sum' || value.aggregation === 'average') &&
    (value.period === 7 || value.period === 30 || value.period === 90)
}

function isCard(value: unknown): value is DashboardCard {
  return isRecord(value) && typeof value.id === 'string' && (value.kind === 'kpi' || value.kind === 'chart')
}

function isSnapshotMetric(value: unknown): value is SnapshotMetric {
  return isRecord(value) && typeof value.column === 'string' && isSummary(value.summary)
}

function isSummary(value: unknown): value is MetricSummary {
  return isRecord(value) && Number.isFinite(value.currentValue) &&
    (value.previousValue === null || Number.isFinite(value.previousValue)) &&
    (value.changePercent === null || Number.isFinite(value.changePercent)) &&
    typeof value.currentLabel === 'string' && typeof value.previousLabel === 'string' &&
    Array.isArray(value.trend) && value.trend.every(point => isRecord(point) &&
      typeof point.label === 'string' && Number.isFinite(point.value))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
