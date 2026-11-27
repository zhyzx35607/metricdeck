import type { AlertSeverity, DashboardDataset } from '../types/dashboard'

export interface ValidationResult {
  valid: boolean
  errors: string[]
  data?: DashboardDataset
}

const VALID_SEVERITIES = new Set<AlertSeverity>(['critical', 'warning', 'info'])

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val)
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0
}

function isFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val)
}

/**
 * Validate raw JSON string or object against MetricDeck's DashboardDataset schema.
 * Provides human-readable field path diagnostics for the Live Studio Drawer.
 */
export function validateDashboardJson(input: string | unknown): ValidationResult {
  let parsed: unknown = input
  if (typeof input === 'string') {
    try {
      parsed = JSON.parse(input)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid JSON syntax'
      return { valid: false, errors: [`JSON Parse Error: ${msg}`] }
    }
  }

  const errors: string[] = []
  if (!isRecord(parsed)) {
    return { valid: false, errors: ['Root payload must be a JSON object.'] }
  }

  if (!isNonEmptyString(parsed.id)) errors.push('Field "id" must be a non-empty string.')
  if (!isNonEmptyString(parsed.title)) errors.push('Field "title" must be a non-empty string.')
  if (!isNonEmptyString(parsed.subtitle)) errors.push('Field "subtitle" must be a non-empty string.')
  if (!isNonEmptyString(parsed.organizationTag)) {
    errors.push('Field "organizationTag" must be a non-empty string.')
  }

  // Validate KPIs
  if (!Array.isArray(parsed.kpis) || parsed.kpis.length === 0) {
    errors.push('Field "kpis" must be a non-empty array of KPI definitions.')
  } else {
    parsed.kpis.forEach((kpi, idx) => {
      if (!isRecord(kpi)) {
        errors.push(`kpis[${idx}] must be an object.`)
        return
      }
      if (!isNonEmptyString(kpi.id)) errors.push(`kpis[${idx}].id must be a non-empty string.`)
      if (!isNonEmptyString(kpi.label)) errors.push(`kpis[${idx}].label must be a non-empty string.`)
      if (!isFiniteNumber(kpi.value)) errors.push(`kpis[${idx}].value must be a finite number.`)
      if (typeof kpi.unit !== 'string') errors.push(`kpis[${idx}].unit must be a string.`)
      if (!isFiniteNumber(kpi.deltaPercent)) {
        errors.push(`kpis[${idx}].deltaPercent must be a finite number.`)
      }
      if (!Array.isArray(kpi.sparkline) || !kpi.sparkline.every(isFiniteNumber)) {
        errors.push(`kpis[${idx}].sparkline must be an array of finite numbers.`)
      }
    })
  }

  // Validate Rose Sectors
  if (!Array.isArray(parsed.roseSectors) || parsed.roseSectors.length === 0) {
    errors.push('Field "roseSectors" must be a non-empty array.')
  } else {
    parsed.roseSectors.forEach((sec, idx) => {
      if (!isRecord(sec)) {
        errors.push(`roseSectors[${idx}] must be an object.`)
        return
      }
      if (!isNonEmptyString(sec.id)) errors.push(`roseSectors[${idx}].id must be a non-empty string.`)
      if (!isNonEmptyString(sec.name)) errors.push(`roseSectors[${idx}].name must be a non-empty string.`)
      if (!isFiniteNumber(sec.value) || sec.value < 0) {
        errors.push(`roseSectors[${idx}].value must be a non-negative number.`)
      }
      if (!isNonEmptyString(sec.color)) errors.push(`roseSectors[${idx}].color must be a color string.`)
    })
  }

  // Validate Trend
  if (!isRecord(parsed.trend)) {
    errors.push('Field "trend" must be an object.')
  } else {
    if (!isNonEmptyString(parsed.trend.title)) errors.push('trend.title must be a non-empty string.')
    if (!isFiniteNumber(parsed.trend.warningThreshold)) {
      errors.push('trend.warningThreshold must be a finite number.')
    }
    if (!Array.isArray(parsed.trend.points) || parsed.trend.points.length < 2) {
      errors.push('trend.points must contain at least 2 time-series entries.')
    } else {
      parsed.trend.points.forEach((pt, idx) => {
        if (!isRecord(pt)) {
          errors.push(`trend.points[${idx}] must be an object.`)
          return
        }
        if (!isNonEmptyString(pt.timestamp)) {
          errors.push(`trend.points[${idx}].timestamp must be a non-empty string.`)
        }
        if (!isFiniteNumber(pt.primary)) {
          errors.push(`trend.points[${idx}].primary must be a finite number.`)
        }
        if (!isFiniteNumber(pt.secondary)) {
          errors.push(`trend.points[${idx}].secondary must be a finite number.`)
        }
      })
    }
  }

  // Validate Spatial Grid
  if (!Array.isArray(parsed.spatialCells) || parsed.spatialCells.length === 0) {
    errors.push('Field "spatialCells" must be a non-empty array.')
  } else {
    parsed.spatialCells.forEach((cell, idx) => {
      if (!isRecord(cell)) {
        errors.push(`spatialCells[${idx}] must be an object.`)
        return
      }
      if (!isNonEmptyString(cell.id)) errors.push(`spatialCells[${idx}].id must be a non-empty string.`)
      if (!isNonEmptyString(cell.name)) {
        errors.push(`spatialCells[${idx}].name must be a non-empty string.`)
      }
      if (!isFiniteNumber(cell.utilization) || cell.utilization < 0 || cell.utilization > 100) {
        errors.push(`spatialCells[${idx}].utilization must be a number between 0 and 100.`)
      }
    })
  }

  // Validate Alerts
  if (!Array.isArray(parsed.alerts)) {
    errors.push('Field "alerts" must be an array.')
  } else {
    parsed.alerts.forEach((alert, idx) => {
      if (!isRecord(alert)) {
        errors.push(`alerts[${idx}] must be an object.`)
        return
      }
      if (!isNonEmptyString(alert.id)) errors.push(`alerts[${idx}].id must be a non-empty string.`)
      if (typeof alert.severity !== 'string' || !VALID_SEVERITIES.has(alert.severity as AlertSeverity)) {
        errors.push(`alerts[${idx}].severity must be one of critical | warning | info.`)
      }
      if (!isNonEmptyString(alert.message)) {
        errors.push(`alerts[${idx}].message must be a non-empty string.`)
      }
    })
  }

  if (errors.length > 0) {
    return { valid: false, errors }
  }

  return {
    valid: true,
    errors: [],
    data: parsed as unknown as DashboardDataset
  }
}
