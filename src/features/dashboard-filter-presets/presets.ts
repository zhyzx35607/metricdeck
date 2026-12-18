import type { DashboardFilters } from '../dashboard-views/views'
import { copyMetricTargets, isMetricChartTypeMap, isMetricTargetMap } from '../metric-targets/targets'

export interface DashboardFilterPreset {
  id: string
  name: string
  sourceKey: string
  filters: DashboardFilters
  createdAt: string
  updatedAt: string
}

export interface DashboardFilterPresetOptions {
  id?: string
  now?: string
}

interface StoredDashboardFilterPreset extends DashboardFilterPreset {
  sourceKeyFormat?: 'filename'
}

export const dashboardFilterPresetStorageKey = 'metricdeck.dashboard-filter-presets.v1'

export function listDashboardFilterPresets(sourceKey: string): DashboardFilterPreset[] {
  const key = normalizeSourceKey(sourceKey)
  return loadPresets(key).filter(preset => preset.sourceKey === key).map(copyPreset)
}

export function createDashboardFilterPreset(
  sourceKey: string,
  name: string,
  filters: DashboardFilters,
  options: DashboardFilterPresetOptions = {}
): DashboardFilterPreset {
  const key = normalizeSourceKey(sourceKey)
  const presetName = normalizeName(name)
  if (!isDashboardFilters(filters)) throw new Error('筛选条件无效。')

  const now = options.now ?? new Date().toISOString()
  const id = options.id ?? makeId()
  if (!id.trim()) throw new Error('预设标识不能为空。')
  const preset: StoredDashboardFilterPreset = {
    id,
    name: presetName,
    sourceKey: key,
    sourceKeyFormat: 'filename',
    filters: copyFilters(filters),
    createdAt: now,
    updatedAt: now
  }
  const presets = loadPresets(key, true).filter(item => item.id !== preset.id || item.sourceKey !== key)
  savePresets([preset, ...presets])
  return copyPreset(preset)
}

export function renameDashboardFilterPreset(
  sourceKey: string,
  id: string,
  name: string,
  now = new Date().toISOString()
): DashboardFilterPreset | null {
  const key = normalizeSourceKey(sourceKey)
  const presetName = normalizeName(name)
  let renamed: DashboardFilterPreset | null = null
  const presets = loadPresets(key, true).map(preset => {
    if (preset.sourceKey !== key || preset.id !== id) return preset
    const updated = { ...preset, name: presetName, updatedAt: now }
    renamed = updated
    return updated
  })
  if (renamed) savePresets(presets)
  return renamed ? copyPreset(renamed) : null
}

export function deleteDashboardFilterPreset(sourceKey: string, id: string): boolean {
  const key = normalizeSourceKey(sourceKey)
  const presets = loadPresets(key, true)
  const remaining = presets.filter(preset => preset.sourceKey !== key || preset.id !== id)
  if (remaining.length === presets.length) return false
  savePresets(remaining)
  return true
}

function loadPresets(migrateLegacyForSource: string, throwOnReadError = false): StoredDashboardFilterPreset[] {
  let stored: string | null
  try {
    if (typeof localStorage === 'undefined') return []
    stored = localStorage.getItem(dashboardFilterPresetStorageKey)
  } catch (error) {
    if (throwOnReadError) throw error
    return []
  }

  try {
    const saved: unknown = JSON.parse(stored ?? '[]')
    if (!Array.isArray(saved)) throw new Error('筛选预设存储格式无效。')

    let migrated = false
    const presets = saved.filter(isDashboardFilterPreset).map((value): StoredDashboardFilterPreset => {
      const preset = copyPreset(value)
      if (value.sourceKeyFormat === 'filename') return { ...preset, sourceKeyFormat: 'filename' }
      if (value.sourceKey !== migrateLegacyForSource && !isLegacySourceKeyFor(value.sourceKey, migrateLegacyForSource)) return preset
      migrated = true
      return { ...preset, sourceKey: migrateLegacyForSource, sourceKeyFormat: 'filename' }
    })
    if (migrated) {
      try {
        savePresets(presets)
      } catch {
        return presets
      }
    }
    return presets
  } catch (error) {
    if (throwOnReadError) throw error
    return []
  }
}

function isLegacySourceKeyFor(sourceKey: string, sourceName: string): boolean {
  const prefix = `${sourceName}:`
  return sourceKey.startsWith(prefix) && /^[\da-f]{1,8}$/i.test(sourceKey.slice(prefix.length))
}

function savePresets(presets: StoredDashboardFilterPreset[]): void {
  localStorage.setItem(dashboardFilterPresetStorageKey, JSON.stringify(presets))
}

function copyPreset(preset: DashboardFilterPreset): DashboardFilterPreset {
  return {
    id: preset.id,
    name: preset.name,
    sourceKey: preset.sourceKey,
    filters: copyFilters(preset.filters),
    createdAt: preset.createdAt,
    updatedAt: preset.updatedAt
  }
}

function copyFilters(filters: DashboardFilters): DashboardFilters {
  return {
    dateColumn: filters.dateColumn,
    selectedMeasures: [...filters.selectedMeasures],
    ...(filters.derivedMeasures ? { derivedMeasures: [...filters.derivedMeasures] } : {}),
    ...(filters.metricTargets !== undefined ? { metricTargets: copyMetricTargets(filters.metricTargets) } : {}),
    ...(filters.chartTypes !== undefined ? { chartTypes: { ...filters.chartTypes } } : {}),
    aggregation: filters.aggregation,
    period: filters.period,
    ...(filters.dimensionColumn !== undefined ? { dimensionColumn: filters.dimensionColumn } : {}),
    ...(filters.dimensionValue !== undefined ? { dimensionValue: filters.dimensionValue } : {}),
    ...(filters.smoothingWindow !== undefined ? { smoothingWindow: filters.smoothingWindow } : {}),
    ...(filters.missingDatePolicy !== undefined ? { missingDatePolicy: filters.missingDatePolicy } : {}),
    ...(filters.monthlyTarget ? {
      monthlyTarget: {
        metricColumn: filters.monthlyTarget.metricColumn,
        month: filters.monthlyTarget.month,
        dimensionColumn: filters.monthlyTarget.dimensionColumn,
        dimensionValue: filters.monthlyTarget.dimensionValue,
        ...(filters.monthlyTarget.targetValue !== undefined ? { targetValue: filters.monthlyTarget.targetValue } : {})
      }
    } : {})
  }
}

function isDashboardFilterPreset(value: unknown): value is StoredDashboardFilterPreset {
  if (!isRecord(value)) return false
  return typeof value.id === 'string' && value.id.length > 0 &&
    typeof value.name === 'string' && value.name.trim().length > 0 &&
    typeof value.sourceKey === 'string' && value.sourceKey.trim().length > 0 &&
    (value.sourceKeyFormat === undefined || value.sourceKeyFormat === 'filename') &&
    typeof value.createdAt === 'string' && typeof value.updatedAt === 'string' &&
    isDashboardFilters(value.filters)
}

function isDashboardFilters(value: unknown): value is DashboardFilters {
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
    (value.monthlyTarget === undefined || isMonthlyTarget(value.monthlyTarget))
}

function isMonthlyTarget(value: unknown): boolean {
  if (!isRecord(value)) return false
  return typeof value.metricColumn === 'string' &&
    typeof value.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(value.month) &&
    typeof value.dimensionColumn === 'string' && typeof value.dimensionValue === 'string' &&
    (value.targetValue === undefined || (typeof value.targetValue === 'number' && Number.isFinite(value.targetValue) && value.targetValue > 0))
}

function normalizeSourceKey(sourceKey: string): string {
  const key = sourceKey.trim()
  if (!key) throw new Error('数据源标识不能为空。')
  return key
}

function normalizeName(name: string): string {
  const normalized = name.trim()
  if (!normalized) throw new Error('预设名称不能为空。')
  return normalized
}

function makeId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `filter-preset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
