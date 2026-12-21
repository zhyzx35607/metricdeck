import { cloneScenarioDataset, demoCharts } from '../data/presets'
import type { DashboardDataset, ScenarioId } from '../types/dashboard'
import { normalizeBusinessEventState } from '../features/business-event-annotations/events'

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const palette = ['#22d3ee','#a78bfa','#34d399','#f59e0b','#fb7185']
const limits: Record<string,number> = {
  kpis:24, roseSectors:48, points:240, spatialCells:72, subMetrics:24, alerts:200,
  flows:120, edges:120, dimensions:12, series:5, values:12, spans:150, nodes:80,
  distributions:12, samples:512, gauges:6, sparkline:100
}
const optional = ['decimals','inverseTrend','accent','cumulative','observations','aggregation','description','status','acknowledged','metricId','chartId','metricThresholds','annotations','goalLine','detailContext']
const percent = new Set(['utilization','health','threshold','value'])
const defaults: Record<string, unknown> = {
  decimals:0, inverseTrend:false, accent:palette[0], cumulative:false, description:'',
  status:'optimal', acknowledged:false
}

export function repairDashboard(input: unknown, scenario: ScenarioId = 'smart-campus') {
  const changes: string[] = []
  const recordChange = (path: string, reason: string) => changes.push(`${path || '$'}: ${reason}`)
  let source = input
  if (typeof source === 'string') {
    try { source = JSON.parse(source) }
    catch { recordChange('$','Invalid JSON syntax; restored template.'); source = undefined }
  }
  const base = cloneScenarioDataset(scenario)
  base.annotations ??= cloneScenarioDataset('smart-campus').annotations ?? []
  const segments = (path: string) => path.replace(/\[\d+\]/g,'').split('.')
  const merge = (seed: unknown, value: unknown, path: string): unknown => {
    const parts = segments(path), field = parts.at(-1)!
    if (Array.isArray(seed)) {
      if (!Array.isArray(value)) { recordChange(path,'Filled missing or invalid list'); return seed }
      const min = field === 'points' ? 2 : ['kpis','roseSectors','spatialCells','dimensions','samples'].includes(field) ? 1 : 0
      const length = Math.min(limits[field] ?? 100, Math.max(min, value.length))
      if (length !== value.length) recordChange(path,`Adjusted list size to ${length}`)
      return Array.from({length},(_,i) => merge(seed[i % seed.length] ?? seed[0],value[i],`${path}[${i}]`))
    }
    if (isRecord(seed)) {
      if (!isRecord(value)) { recordChange(path,'Restored missing or invalid object'); value = {} }
      const supplied = isRecord(value) ? value : {}
      const thresholdRule = field === 'metricThresholds' && parts.length === 1
      const result: Record<string,unknown> = {}
      for (const [key,template] of Object.entries(seed)) {
        const optionalField = optional.includes(key) || (thresholdRule &&
          ['direction','warning','critical','warningAfterMissing','criticalAfterMissing','lowerBound','upperBound'].includes(key))
        const fieldPath = path ? `${path}.${key}` : key
        if (optionalField && supplied[key] === undefined) continue
        const merged = merge(template,supplied[key],fieldPath)
        if (merged !== undefined) result[key] = merged
      }
      for (const key of [...optional, ...(thresholdRule ? ['lowerBound','upperBound'] : [])]) {
        if (Object.hasOwn(seed,key) || supplied[key] === undefined) continue
        const fieldPath = path ? `${path}.${key}` : key
        const allowed = (parts[0] === 'kpis' && parts.length === 1 && ['decimals','inverseTrend','accent','cumulative','observations','aggregation','detailContext'].includes(key)) ||
          (field === 'trend' && key === 'goalLine') ||
          (field === 'roseSectors' && key === 'description') ||
          (field === 'subMetrics' && key === 'status') ||
          (field === 'alerts' && key === 'acknowledged') ||
          (thresholdRule && supplied.type === 'numeric' && ['lowerBound','upperBound'].includes(key))
        if (allowed && key === 'goalLine') {
          const goal = supplied[key]
          if (isRecord(goal) && typeof goal.value === 'number' && Number.isFinite(goal.value) &&
              (goal.series === 'primary' || goal.series === 'secondary') &&
              (goal.direction === 'higher' || goal.direction === 'lower')) {
            const value = Math.min(1e12, Math.max(-1e12, goal.value))
            if (value !== goal.value) recordChange(fieldPath, `Limited goal value to ${value}`)
            result[key] = {
              value,
              series: goal.series,
              direction: goal.direction,
              ...(typeof goal.name === 'string' ? { name: goal.name.trim().slice(0, 60) || '目标线' } : {})
            }
          } else {
            recordChange(fieldPath, 'Removed an invalid trend goal line')
          }
        } else if (allowed && key === 'observations') {
          if (!Array.isArray(supplied[key])) {
            recordChange(fieldPath, 'Restored an invalid observation list')
            continue
          }
          result[key] = supplied[key].flatMap((observation, index) => {
            const observationPath = `${fieldPath}[${index}]`
            if (!isRecord(observation) || typeof observation.date !== 'string' ||
                !/^\d{4}-\d{2}-\d{2}$/.test(observation.date) ||
                (observation.value !== null &&
                  (typeof observation.value !== 'number' || !Number.isFinite(observation.value)))) {
              recordChange(observationPath, 'Removed an invalid metric observation')
              return []
            }
            const timestamp = Date.parse(`${observation.date}T00:00:00Z`)
            if (!Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== observation.date) {
              recordChange(observationPath, 'Removed an invalid metric observation date')
              return []
            }
            return [{ date: observation.date, value: observation.value }]
          })
        } else if (allowed && key === 'cumulative') {
          if (typeof supplied[key] === 'boolean') result[key] = supplied[key]
          else {
            recordChange(fieldPath, 'Restored an invalid cumulative metric flag')
            result[key] = false
          }
        } else if (allowed && key === 'aggregation') {
          if (supplied[key] === 'sum' || supplied[key] === 'count' || supplied[key] === 'average') result[key] = supplied[key]
          else {
            recordChange(fieldPath, 'Restored an invalid metric aggregation')
            result[key] = 'sum'
          }
        } else if (allowed && key === 'detailContext') {
          if (typeof supplied[key] === 'string' && supplied[key].trim()) {
            const detailContext = supplied[key].trim()
            if (detailContext.length <= 500) result[key] = detailContext
            else {
              recordChange(fieldPath, 'Trimmed metric detail context to 500 characters')
              result[key] = detailContext.slice(0, 500)
            }
          } else {
            recordChange(fieldPath, 'Removed an invalid metric detail context')
          }
        } else if (allowed && ['lowerBound','upperBound'].includes(key)) {
          if (typeof supplied[key] === 'number' && Number.isFinite(supplied[key])) result[key] = supplied[key]
          else recordChange(fieldPath, 'Removed an invalid metric threshold bound')
        } else if (allowed) {
          result[key] = defaults[key]
        }
      }
      return result
    }
    if (typeof seed === 'number') {
      if (field === 'value' && parts.includes('kpis') && value === null) return null
      let n = typeof value === 'number' && Number.isFinite(value) ? value : seed
      const bounded = percent.has(field) && ((field !== 'value' && field !== 'threshold') || parts.includes('gauges'))
      if (parts.includes('values')) n = Math.min(100,Math.max(0,n))
      if (bounded) n = Math.min(100,Math.max(0,n))
      else if (['weight','value','loadValue','start','duration','samples','primary','secondary','sparkline','warningThreshold','deltaPercent'].includes(field)) n = Math.min(1e12,Math.max(field === 'deltaPercent' ? -1e6 : 0,n))
      else if (['depth','decimals','spatialColumns'].includes(field)) n = Math.max(field === 'spatialColumns' ? 1 : 0,Math.min(field === 'decimals' ? 6 : 12,Math.round(n)))
      if (n !== value) recordChange(path,`Set to ${n}`)
      return n
    }
    if (typeof seed === 'string') {
      if (field === 'detailContext') {
        if (typeof value === 'string' && value.trim()) {
          const detailContext = value.trim()
          if (detailContext.length <= 500) return detailContext
          recordChange(path,'Trimmed metric detail context to 500 characters')
          return detailContext.slice(0,500)
        }
        recordChange(path,'Removed an invalid metric detail context')
        return undefined
      }
      if (field === 'color' || field === 'accent') {
        if (typeof value === 'string' && /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value)) return value
        const index = Number(path.match(/\[(\d+)\]/)?.[1] ?? 0), color = palette[index % palette.length]!
        recordChange(path,`Set color to ${color}`)
        return color
      }
      if (typeof value === 'string' && (value.trim() || ['unit','primaryUnit','secondaryUnit','loadUnit','description','metricId'].includes(field)) &&
          (field !== 'severity' || ['critical','warning','info'].includes(value)) &&
          (field !== 'status' || ['optimal','elevated','critical'].includes(value))) {
        if (value.length <= 500) return value
        recordChange(path,'Trimmed to 500 characters')
        return value.slice(0,500)
      }
    }
    if (typeof seed === 'boolean' && typeof value === 'boolean') return value
    recordChange(path,`Restored ${JSON.stringify(seed)}`)
    return seed
  }

  const data = merge(base,source,'') as DashboardDataset
  if (isRecord(source)) {
    if (!Array.isArray(source.metricThresholds)) data.metricThresholds = []
    if (source.businessEvents !== undefined) data.businessEvents = normalizeBusinessEventState(source.businessEvents)
  }
  for (const group of [data.kpis,data.roseSectors,data.spatialCells,data.alerts,data.advanced!.nodes]) {
    const used = new Set<string>()
    for (const item of group) {
      const original = item.id
      let suffix = 2
      while (used.has(item.id)) item.id = `${original}-${suffix++}`
      used.add(item.id)
      if (original !== item.id) recordChange('id',`Renamed duplicate ${original} to ${item.id}`)
    }
  }
  const advanced = data.advanced ?? demoCharts(scenario)
  const ids = new Set(advanced.nodes.map(node => node.id))
  advanced.edges = advanced.edges.filter((edge,index) => {
    if (ids.has(edge.from) && ids.has(edge.to)) return true
    recordChange(`advanced.edges[${index}]`,'Removed link with unknown endpoint')
    return false
  })
  for (const series of advanced.series) {
    if (series.values.length !== advanced.dimensions.length) recordChange(`advanced.series.${series.name}.values`,'Aligned scores to dimensions')
    series.values = advanced.dimensions.map((_,index) => series.values[index] ?? 0)
  }
  data.advanced = advanced
  return {data,changes}
}
