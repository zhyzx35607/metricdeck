import {
  summarizeMetric,
  type Aggregation,
  type CsvTable,
  type MetricSummary,
  type ReportingPeriod
} from '../csv-scorecards/data'
import type { SnapshotMetric } from '../csv-scorecards/snapshot'
import { normalizeBusinessEventState, type BusinessEventState } from '../business-event-annotations/events'
import type { MissingDatePolicy, MovingAverageWindow } from '../trend-smoothing/calculations'
import { copyMetricTargets, isMetricChartTypeMap, isMetricTargetMap, type MetricChartType, type MetricTarget } from '../metric-targets/targets'

export interface DashboardFilters {
  dateColumn: string
  selectedMeasures: string[]
  derivedMeasures?: string[]
  metricTargets?: Record<string, MetricTarget>
  chartTypes?: Record<string, MetricChartType>
  aggregation: Aggregation
  period: ReportingPeriod
  dimensionColumn?: string
  dimensionValue?: string
  smoothingWindow?: 0 | MovingAverageWindow
  missingDatePolicy?: MissingDatePolicy
  monthlyTarget?: {
    metricColumn: string
    month: string
    dimensionColumn: string
    dimensionValue: string
    targetValue?: number
  }
}

export interface SegmentChangeCardAnalysis {
  measureColumn: string
  dateColumn: string
  dimension: string
  currentPeriod: string
  previousPeriod: string
  currentTotal: number
  previousTotal: number
  totalChange: number
  segments: Array<{
    value: string
    currentValue: number
    previousValue: number
    change: number
    contributionPercent: number | null
  }>
}

export type DashboardCard =
  | { id: string; kind: 'kpi' | 'chart' }
  | { id: string; kind: 'segment-change'; analysis: SegmentChangeCardAnalysis }

export interface DashboardView {
  id: string
  name: string
  filters: DashboardFilters
  cards: DashboardCard[]
  annotations: string[]
  businessEvents?: BusinessEventState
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
  businessEvents?: BusinessEventState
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
    cards: copyCards(draft.cards ?? defaultCards([...draft.filters.selectedMeasures, ...(draft.filters.derivedMeasures ?? [])])),
    annotations: [...(draft.annotations ?? [])],
    businessEvents: copyBusinessEventState(draft.businessEvents),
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
    businessEvents: copyBusinessEventState(view.businessEvents),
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

export function syncDashboardCards(cards: DashboardCard[], measures: string[]): DashboardCard[] {
  const selected = new Set(measures)
  const retained = cards.filter(card => selected.has(card.kind === 'segment-change' ? card.analysis.measureColumn : card.id))
  const existing = new Set(retained.map(card => `${card.kind}:${card.id}`))
  const missing = defaultCards([...selected]).filter(card => !existing.has(`${card.kind}:${card.id}`))
  return [...retained, ...missing]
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
    derivedMeasures: [...(filters.derivedMeasures ?? [])],
    ...(filters.metricTargets !== undefined ? { metricTargets: copyMetricTargets(filters.metricTargets) } : {}),
    ...(filters.chartTypes !== undefined ? { chartTypes: { ...filters.chartTypes } } : {}),
    aggregation: filters.aggregation,
    period: filters.period,
    ...(filters.dimensionColumn !== undefined ? { dimensionColumn: filters.dimensionColumn } : {}),
    ...(filters.dimensionValue !== undefined ? { dimensionValue: filters.dimensionValue } : {}),
    ...(filters.smoothingWindow !== undefined ? { smoothingWindow: filters.smoothingWindow } : {}),
    ...(filters.missingDatePolicy !== undefined ? { missingDatePolicy: filters.missingDatePolicy } : {}),
    ...(filters.monthlyTarget ? { monthlyTarget: { ...filters.monthlyTarget } } : {})
  }
}

function copyCards(cards: DashboardCard[]): DashboardCard[] {
  return cards.map(card => ({ ...card }))
}

function copyBusinessEventState(value: BusinessEventState | undefined): BusinessEventState {
  const state = normalizeBusinessEventState(value)
  return { hidden: state.hidden, events: state.events.map(event => ({ ...event, metricIds: [...event.metricIds] })) }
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
  if (view.businessEvents !== undefined && !isRecord(view.businessEvents)) return false
  if (typeof value.sourceName !== 'string' || !Array.isArray(value.metrics) || !value.metrics.every(isSnapshotMetric)) return false
  view.businessEvents = normalizeBusinessEventState(view.businessEvents)
  return true
}

function isFilters(value: unknown): value is DashboardFilters {
  if (!isRecord(value)) return false
  return typeof value.dateColumn === 'string' &&
    Array.isArray(value.selectedMeasures) && value.selectedMeasures.every(item => typeof item === 'string') &&
    (value.derivedMeasures === undefined || (Array.isArray(value.derivedMeasures) && value.derivedMeasures.every(item => typeof item === 'string'))) &&
    (value.metricTargets === undefined || isMetricTargetMap(value.metricTargets)) &&
    (value.chartTypes === undefined || isMetricChartTypeMap(value.chartTypes)) &&
    (value.aggregation === 'sum' || value.aggregation === 'count' || value.aggregation === 'average') &&
    (value.period === 7 || value.period === 30 || value.period === 90) &&
    (value.dimensionColumn === undefined || typeof value.dimensionColumn === 'string') &&
    (value.dimensionValue === undefined || typeof value.dimensionValue === 'string') &&
    (value.smoothingWindow === undefined || value.smoothingWindow === 0 || value.smoothingWindow === 7 || value.smoothingWindow === 30) &&
    (value.missingDatePolicy === undefined || value.missingDatePolicy === 'leave' || value.missingDatePolicy === 'zero') &&
    (value.monthlyTarget === undefined || isMonthlyTargetFilter(value.monthlyTarget))
}

function isMonthlyTargetFilter(value: unknown): value is NonNullable<DashboardFilters['monthlyTarget']> {
  if (!isRecord(value)) return false
  return typeof value.metricColumn === 'string' &&
    typeof value.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value.month) &&
    typeof value.dimensionColumn === 'string' && typeof value.dimensionValue === 'string' &&
    (value.targetValue === undefined || (typeof value.targetValue === 'number' && Number.isFinite(value.targetValue) && value.targetValue > 0))
}

function isCard(value: unknown): value is DashboardCard {
  if (!isRecord(value) || typeof value.id !== 'string') return false
  if (value.kind === 'kpi' || value.kind === 'chart') return true
  if (value.kind !== 'segment-change' || !isRecord(value.analysis)) return false
  const analysis = value.analysis
  return typeof analysis.measureColumn === 'string' &&
    typeof analysis.dateColumn === 'string' &&
    typeof analysis.dimension === 'string' &&
    typeof analysis.currentPeriod === 'string' &&
    typeof analysis.previousPeriod === 'string' &&
    Number.isFinite(analysis.currentTotal) &&
    Number.isFinite(analysis.previousTotal) &&
    Number.isFinite(analysis.totalChange) &&
    Array.isArray(analysis.segments) && analysis.segments.every(segment => isRecord(segment) &&
      typeof segment.value === 'string' &&
      Number.isFinite(segment.currentValue) &&
      Number.isFinite(segment.previousValue) &&
      Number.isFinite(segment.change) &&
      (segment.contributionPercent === null || Number.isFinite(segment.contributionPercent)))
}

function isSnapshotMetric(value: unknown): value is SnapshotMetric {
  return isRecord(value) && typeof value.column === 'string' &&
    (value.id === undefined || typeof value.id === 'string') &&
    (value.format === undefined || ['number', 'currency', 'percent'].includes(String(value.format))) &&
    (value.currentValueMissing === undefined || typeof value.currentValueMissing === 'boolean') &&
    (value.chartTrend === undefined || (Array.isArray(value.chartTrend) && value.chartTrend.every(point => isRecord(point) &&
      typeof point.date === 'string' && (point.value === null || Number.isFinite(point.value)) &&
      (point.movingAverage === null || Number.isFinite(point.movingAverage)) && Number.isFinite(point.daysIncluded)))) &&
    isSummary(value.summary)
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
