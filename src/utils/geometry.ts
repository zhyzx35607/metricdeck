import type { RoseSectorItem, TrendPoint } from '../types/dashboard'

export interface PolarPoint {
  x: number
  y: number
}

export interface ComputedRoseArc {
  id: string
  name: string
  value: number
  percentage: number
  startAngle: number
  endAngle: number
  midAngle: number
  innerRadius: number
  outerRadius: number
  path: string
  labelPoint: PolarPoint
  centroid: PolarPoint
  color: string
  unit: string
  description?: string
}

/**
 * Convert polar coordinates (angle in radians, 0 = 12 o'clock clockwise) to Cartesian SVG coordinates.
 */
export function polarToCartesian(cx: number, cy: number, radius: number, angleInRadians: number): PolarPoint {
  const adjusted = angleInRadians - Math.PI / 2
  return {
    x: Number((cx + radius * Math.cos(adjusted)).toFixed(3)),
    y: Number((cy + radius * Math.sin(adjusted)).toFixed(3))
  }
}

/**
 * Describe a closed SVG annular sector path (donut or Nightingale rose wedge).
 */
export function buildAnnularSectorPath(
  cx: number,
  cy: number,
  innerRadius: number,
  outerRadius: number,
  startAngle: number,
  endAngle: number
): string {
  const clampedSweep = Math.min(Math.max(endAngle - startAngle, 0.0001), Math.PI * 2 - 0.0001)
  const actualEnd = startAngle + clampedSweep
  const largeArcFlag = clampedSweep > Math.PI ? 1 : 0

  const outerStart = polarToCartesian(cx, cy, outerRadius, startAngle)
  const outerEnd = polarToCartesian(cx, cy, outerRadius, actualEnd)
  const innerEnd = polarToCartesian(cx, cy, innerRadius, actualEnd)
  const innerStart = polarToCartesian(cx, cy, innerRadius, startAngle)

  return [
    `M ${outerStart.x} ${outerStart.y}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArcFlag} 1 ${outerEnd.x} ${outerEnd.y}`,
    `L ${innerEnd.x} ${innerEnd.y}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArcFlag} 0 ${innerStart.x} ${innerStart.y}`,
    'Z'
  ].join(' ')
}

/**
 * Compute Nightingale Rose / Donut sector geometry from raw dimensional metrics.
 */
export function computeRoseSectors(
  items: RoseSectorItem[],
  options: {
    cx?: number
    cy?: number
    innerRadius?: number
    minOuterRadius?: number
    maxOuterRadius?: number
    padAngle?: number
    nightingale?: boolean
  } = {}
): ComputedRoseArc[] {
  const validItems = items.filter((item) => Number.isFinite(item.value) && item.value >= 0)
  if (validItems.length === 0) {
    return []
  }

  const cx = options.cx ?? 160
  const cy = options.cy ?? 140
  const innerRadius = options.innerRadius ?? 42
  const minOuterRadius = options.minOuterRadius ?? 68
  const maxOuterRadius = options.maxOuterRadius ?? 116
  const padAngle = options.padAngle ?? 0.028
  const nightingale = options.nightingale ?? true

  const total = validItems.reduce((acc, item) => acc + item.value, 0)
  const maxValue = Math.max(...validItems.map((item) => item.value), 1)
  const safeTotal = total > 0 ? total : validItems.length

  let cursor = 0
  return validItems.map((item) => {
    const ratio = total > 0 ? item.value / safeTotal : 1 / validItems.length
    const rawSweep = ratio * Math.PI * 2
    const effectivePad = validItems.length > 1 ? Math.min(padAngle, rawSweep * 0.25) : 0
    const startAngle = cursor + effectivePad / 2
    const endAngle = cursor + rawSweep - effectivePad / 2
    const midAngle = (startAngle + endAngle) / 2
    cursor += rawSweep

    const magnitudeRatio = total > 0 ? item.value / maxValue : 0.5
    const outerRadius = nightingale
      ? Number((minOuterRadius + (maxOuterRadius - minOuterRadius) * Math.sqrt(magnitudeRatio)).toFixed(2))
      : maxOuterRadius

    const path = buildAnnularSectorPath(cx, cy, innerRadius, outerRadius, startAngle, endAngle)
    const centroid = polarToCartesian(cx, cy, (innerRadius + outerRadius) / 2, midAngle)
    const labelPoint = polarToCartesian(cx, cy, outerRadius + 16, midAngle)

    return {
      id: item.id,
      name: item.name,
      value: item.value,
      percentage: Number((ratio * 100).toFixed(1)),
      startAngle,
      endAngle,
      midAngle,
      innerRadius,
      outerRadius,
      path,
      labelPoint,
      centroid,
      color: item.color,
      unit: item.unit,
      description: item.description
    }
  })
}

export interface NormalizedTrendCoordinate {
  index: number
  timestamp: string
  x: number
  primaryY: number
  secondaryY: number
  primaryValue: number
  secondaryValue: number
}

export interface NormalizedTrendGeometry {
  coordinates: NormalizedTrendCoordinate[]
  primaryLinePath: string
  primaryAreaPath: string
  secondaryLinePath: string
  warningY: number | null
  primaryBounds: { min: number; max: number }
  secondaryBounds: { min: number; max: number }
}

export interface ChartPadding {
  top: number
  right: number
  bottom: number
  left: number
}

/**
 * Compute nice numeric bounds for an axis, handling flatlines or single-point series gracefully.
 */
export function computeAxisBounds(values: number[], includeValue?: number): { min: number; max: number } {
  const pool = [...values.filter((v) => Number.isFinite(v))]
  if (includeValue !== undefined && Number.isFinite(includeValue)) {
    pool.push(includeValue)
  }
  if (pool.length === 0) {
    return { min: 0, max: 100 }
  }
  let min = Math.min(...pool)
  let max = Math.max(...pool)
  if (min === max) {
    const delta = Math.abs(min) * 0.15 || 10
    min = Math.max(0, min - delta)
    max = max + delta
  } else {
    const span = max - min
    min = Math.max(0, min - span * 0.12)
    max = max + span * 0.12
  }
  return {
    min: Number(min.toFixed(2)),
    max: Number(max.toFixed(2))
  }
}

/**
 * Build smooth cubic Catmull-Rom / monotone-like SVG path or crisp polyline through 2D points.
 */
export function buildSmoothLinePath(points: Array<{ x: number; y: number }>): string {
  if (points.length === 0) return ''
  if (points.length === 1) {
    const p = points[0]!
    return `M ${p.x} ${p.y} L ${p.x} ${p.y}`
  }

  let d = `M ${points[0]!.x} ${points[0]!.y}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!
    const p1 = points[i]!
    const p2 = points[i + 1]!
    const p3 = points[Math.min(points.length - 1, i + 2)]!

    const tension = 0.2
    const cp1x = Number((p1.x + (p2.x - p0.x) * tension).toFixed(2))
    const cp1y = Number((p1.y + (p2.y - p0.y) * tension).toFixed(2))
    const cp2x = Number((p2.x - (p3.x - p1.x) * tension).toFixed(2))
    const cp2y = Number((p2.y - (p3.y - p1.y) * tension).toFixed(2))

    d += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`
  }
  return d
}

/**
 * Normalize dual-axis trend points into SVG viewBox coordinates, paths, and threshold y-level.
 */
export function computeDualAxisTrend(
  points: TrendPoint[],
  options: {
    width?: number
    height?: number
    padding?: ChartPadding
    warningThreshold?: number
  } = {}
): NormalizedTrendGeometry {
  const width = options.width ?? 680
  const height = options.height ?? 250
  const padding: ChartPadding = options.padding ?? { top: 20, right: 48, bottom: 32, left: 48 }

  const plotW = Math.max(1, width - padding.left - padding.right)
  const plotH = Math.max(1, height - padding.top - padding.bottom)
  const baselineY = padding.top + plotH

  if (points.length === 0) {
    return {
      coordinates: [],
      primaryLinePath: '',
      primaryAreaPath: '',
      secondaryLinePath: '',
      warningY: null,
      primaryBounds: { min: 0, max: 100 },
      secondaryBounds: { min: 0, max: 100 }
    }
  }

  const primaryBounds = computeAxisBounds(
    points.map((p) => p.primary),
    options.warningThreshold
  )
  const secondaryBounds = computeAxisBounds(points.map((p) => p.secondary))

  const mapY = (val: number, bounds: { min: number; max: number }): number => {
    const ratio = (val - bounds.min) / Math.max(0.0001, bounds.max - bounds.min)
    const clamped = Math.min(1, Math.max(0, ratio))
    return Number((padding.top + plotH * (1 - clamped)).toFixed(2))
  }

  const coordinates: NormalizedTrendCoordinate[] = points.map((pt, idx) => {
    const xRatio = points.length === 1 ? 0.5 : idx / (points.length - 1)
    const x = Number((padding.left + xRatio * plotW).toFixed(2))
    return {
      index: idx,
      timestamp: pt.timestamp,
      x,
      primaryY: mapY(pt.primary, primaryBounds),
      secondaryY: mapY(pt.secondary, secondaryBounds),
      primaryValue: pt.primary,
      secondaryValue: pt.secondary
    }
  })

  const primaryPts = coordinates.map((c) => ({ x: c.x, y: c.primaryY }))
  const secondaryPts = coordinates.map((c) => ({ x: c.x, y: c.secondaryY }))

  const primaryLinePath = buildSmoothLinePath(primaryPts)
  const secondaryLinePath = buildSmoothLinePath(secondaryPts)

  const firstX = coordinates[0]!.x
  const lastX = coordinates[coordinates.length - 1]!.x
  const primaryAreaPath = `${primaryLinePath} L ${lastX} ${baselineY} L ${firstX} ${baselineY} Z`

  const warningY =
    options.warningThreshold !== undefined && Number.isFinite(options.warningThreshold)
      ? mapY(options.warningThreshold, primaryBounds)
      : null

  return {
    coordinates,
    primaryLinePath,
    primaryAreaPath,
    secondaryLinePath,
    warningY,
    primaryBounds,
    secondaryBounds
  }
}

/**
 * Build compact sparkline polyline string for KPI cards.
 */
export function buildSparklinePolyline(values: number[], width = 108, height = 30, pad = 3): string {
  const clean = values.filter((v) => Number.isFinite(v))
  if (clean.length === 0) return ''
  const min = Math.min(...clean)
  const max = Math.max(...clean)
  const span = max - min || 1
  const innerW = Math.max(1, width - pad * 2)
  const innerH = Math.max(1, height - pad * 2)

  return clean
    .map((val, idx) => {
      const x = clean.length === 1 ? width / 2 : pad + (idx / (clean.length - 1)) * innerW
      const y = pad + innerH * (1 - (val - min) / span)
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

/**
 * Map spatial cell utilization (0-100) to semantic heat intensity level.
 */
export function classifyUtilizationBand(utilization: number): 'low' | 'balanced' | 'high' | 'critical' {
  if (utilization >= 90) return 'critical'
  if (utilization >= 76) return 'high'
  if (utilization >= 45) return 'balanced'
  return 'low'
}
