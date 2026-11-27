import { describe, expect, it } from 'vitest'
import {
  buildAnnularSectorPath,
  buildSmoothLinePath,
  buildSparklinePolyline,
  classifyUtilizationBand,
  computeAxisBounds,
  computeDualAxisTrend,
  computeRoseSectors,
  polarToCartesian
} from '../src/utils/geometry'

describe('geometry utilities', () => {
  it('converts 12 o-clock polar angle (0 rad) directly above center', () => {
    const pt = polarToCartesian(100, 100, 50, 0)
    expect(pt.x).toBe(100)
    expect(pt.y).toBe(50)
  })

  it('converts 90-degree clockwise polar angle (PI/2) to the right of center', () => {
    const pt = polarToCartesian(100, 100, 50, Math.PI / 2)
    expect(pt.x).toBe(150)
    expect(pt.y).toBe(100)
  })

  it('builds valid closed SVG annular sector path', () => {
    const d = buildAnnularSectorPath(145, 130, 42, 110, 0, Math.PI / 2)
    expect(d.startsWith('M ')).toBe(true)
    expect(d).toContain(' A 110 110 ')
    expect(d).toContain(' A 42 42 ')
    expect(d.endsWith('Z')).toBe(true)
  })

  it('computes Nightingale rose sectors with monotonic outer radii and 100% total share', () => {
    const arcs = computeRoseSectors([
      { id: 'a', name: 'Alpha', value: 100, unit: 'u', color: '#22d3ee' },
      { id: 'b', name: 'Beta', value: 300, unit: 'u', color: '#818cf8' }
    ])
    expect(arcs).toHaveLength(2)
    expect(arcs[0]!.percentage).toBe(25)
    expect(arcs[1]!.percentage).toBe(75)
    expect(arcs[1]!.outerRadius).toBeGreaterThan(arcs[0]!.outerRadius)
  })

  it('computes uniform outer radii when nightingale mode is disabled (Ring Donut)', () => {
    const arcs = computeRoseSectors(
      [
        { id: 'a', name: 'Alpha', value: 10, unit: 'u', color: '#22d3ee' },
        { id: 'b', name: 'Beta', value: 90, unit: 'u', color: '#818cf8' }
      ],
      { nightingale: false, maxOuterRadius: 112 }
    )
    expect(arcs[0]!.outerRadius).toBe(112)
    expect(arcs[1]!.outerRadius).toBe(112)
  })

  it('returns empty array when rose sector inputs are empty or negative', () => {
    expect(computeRoseSectors([])).toEqual([])
    expect(
      computeRoseSectors([{ id: 'neg', name: 'Invalid', value: -5, unit: 'u', color: '#000' }])
    ).toEqual([])
  })

  it('handles flatline axis bounds gracefully without zero-span division', () => {
    const bounds = computeAxisBounds([50, 50, 50])
    expect(bounds.max).toBeGreaterThan(bounds.min)
  })

  it('expands axis bounds to include warning threshold when above series max', () => {
    const geom = computeDualAxisTrend(
      [
        { timestamp: '00:00', primary: 100, secondary: 10 },
        { timestamp: '06:00', primary: 200, secondary: 20 }
      ],
      { warningThreshold: 300 }
    )
    expect(geom.primaryBounds.max).toBeGreaterThanOrEqual(300)
    expect(geom.warningY).not.toBeNull()
    expect(geom.coordinates).toHaveLength(2)
  })

  it('normalizes dual-axis trend geometry for single-point and empty series', () => {
    const empty = computeDualAxisTrend([])
    expect(empty.coordinates).toEqual([])
    expect(empty.primaryLinePath).toBe('')

    const single = computeDualAxisTrend([{ timestamp: '12:00', primary: 42, secondary: 7 }])
    expect(single.coordinates).toHaveLength(1)
    expect(single.primaryLinePath).toContain('M ')
  })

  it('builds smooth cubic bezier line paths and sparkline polylines', () => {
    const path = buildSmoothLinePath([
      { x: 0, y: 100 },
      { x: 50, y: 40 },
      { x: 100, y: 70 }
    ])
    expect(path).toContain(' C ')

    const spark = buildSparklinePolyline([10, 20, 15, 30], 100, 30, 2)
    expect(spark.split(' ')).toHaveLength(4)
  })

  it('classifies spatial utilization bands accurately', () => {
    expect(classifyUtilizationBand(20)).toBe('low')
    expect(classifyUtilizationBand(60)).toBe('balanced')
    expect(classifyUtilizationBand(82)).toBe('high')
    expect(classifyUtilizationBand(94)).toBe('critical')
  })
})
