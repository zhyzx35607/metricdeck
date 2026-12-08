import { describe, expect, it } from 'vitest'
import { buildPivot } from '../src/features/pivot-table/calculations'
import { parseCsv } from '../src/features/csv-scorecards/data'

describe('pivot table calculations', () => {
  const rows = parseCsv([
    'month,region,sales',
    '2026-01,East,100',
    '2026-01,East,0',
    '2026-01,South,80',
    '2026-02,East,120',
    '2026-02,South,60',
    '2026-02,North,40',
    ',South,20',
    '2026-01,,50'
  ].join('\n')).rows

  it('weights row, column, and grand averages by their raw records', () => {
    const result = buildPivot(rows, 'region', 'month', 'sales', 'average')

    expect(result.rowTotals.East).toBeCloseTo(220 / 3)
    expect(result.columnTotals['2026-01']).toBe(57.5)
    expect(result.grandTotal).toBe(58.75)
    expect(result.rowValues).toContain('')
    expect(result.cells['South']['2026-01']).toBe(80)
    expect(result.cells.North['2026-01']).toBeNull()
  })

  it('preserves zero values, blank dimension groups, and absent combinations', () => {
    const result = buildPivot(rows, 'region', 'month', 'sales', 'sum')
    const zeroOnly = buildPivot([{ month: '2026-01', region: 'Zero', sales: '0' }], 'region', 'month', 'sales', 'sum')

    expect(result.cells.East['2026-01']).toBe(100)
    expect(zeroOnly.cells.Zero['2026-01']).toBe(0)
    expect(result.cells.North['2026-01']).toBeNull()
    expect(result.cells['']['2026-01']).toBe(50)
    expect(result.cells.South['']).toBe(20)
    expect(result.grandTotal).toBe(470)
    expect(result.rowTotals.East).toBe(220)
  })

  it('counts source records, including zero-valued records', () => {
    const result = buildPivot(rows, 'region', 'month', 'sales', 'count')

    expect(result.cells.East['2026-01']).toBe(2)
    expect(result.rowTotals.East).toBe(3)
    expect(result.columnTotals['2026-01']).toBe(4)
    expect(result.grandTotal).toBe(8)
  })
})
