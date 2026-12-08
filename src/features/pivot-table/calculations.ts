import { numericValue, type CsvRecord } from '../csv-scorecards/data'

export type PivotAggregation = 'sum' | 'average' | 'count'

export interface PivotResult {
  rowValues: string[]
  columnValues: string[]
  cells: Record<string, Record<string, number | null>>
  rowTotals: Record<string, number | null>
  columnTotals: Record<string, number | null>
  grandTotal: number | null
}

interface Accumulator {
  sum: number
  numericCount: number
  recordCount: number
}

export function buildPivot(
  rows: CsvRecord[],
  rowField: string,
  columnField: string,
  measureField: string,
  aggregation: PivotAggregation,
  rowDomain: string[] = [],
  columnDomain: string[] = []
): PivotResult {
  const rowValues = [...new Set([...rows.map((row) => row[rowField] ?? ''), ...rowDomain])].sort()
  const columnValues = [...new Set([...rows.map((row) => row[columnField] ?? ''), ...columnDomain])].sort()
  const cellGroups = new Map<string, Map<string, Accumulator>>()
  const rowGroups = new Map<string, Accumulator>()
  const columnGroups = new Map<string, Accumulator>()
  const grandGroup: Accumulator = { sum: 0, numericCount: 0, recordCount: 0 }

  for (const row of rows) {
    const rowValue = row[rowField] ?? ''
    const columnValue = row[columnField] ?? ''
    const value = aggregation === 'count' ? null : numericValue(row[measureField] ?? '')
    const cellGroup = cellGroups.get(rowValue) ?? new Map<string, Accumulator>()
    const accumulator = cellGroup.get(columnValue) ?? emptyAccumulator()
    addRecord(accumulator, value)
    cellGroup.set(columnValue, accumulator)
    cellGroups.set(rowValue, cellGroup)
    addRecord(getAccumulator(rowGroups, rowValue), value)
    addRecord(getAccumulator(columnGroups, columnValue), value)
    addRecord(grandGroup, value)
  }

  const cells = Object.fromEntries(rowValues.map((rowValue) => [
    rowValue,
    Object.fromEntries(columnValues.map((columnValue) => {
      const group = cellGroups.get(rowValue)?.get(columnValue)
      return [columnValue, group ? resultValue(group, aggregation) : null]
    }))
  ]))
  const rowTotals = Object.fromEntries(rowValues.map((value) => [
    value,
    rowGroups.has(value) ? resultValue(rowGroups.get(value)!, aggregation) : null
  ]))
  const columnTotals = Object.fromEntries(columnValues.map((value) => [
    value,
    columnGroups.has(value) ? resultValue(columnGroups.get(value)!, aggregation) : null
  ]))

  return {
    rowValues,
    columnValues,
    cells,
    rowTotals,
    columnTotals,
    grandTotal: resultValue(grandGroup, aggregation)
  }
}

function emptyAccumulator(): Accumulator {
  return { sum: 0, numericCount: 0, recordCount: 0 }
}

function getAccumulator(groups: Map<string, Accumulator>, key: string): Accumulator {
  const existing = groups.get(key)
  if (existing) return existing
  const created = emptyAccumulator()
  groups.set(key, created)
  return created
}

function addRecord(accumulator: Accumulator, value: number | null): void {
  accumulator.recordCount += 1
  if (value === null) return
  accumulator.sum += value
  accumulator.numericCount += 1
}

function resultValue(accumulator: Accumulator, aggregation: PivotAggregation): number | null {
  if (aggregation === 'count') return accumulator.recordCount
  if (aggregation === 'sum') return accumulator.sum
  return accumulator.numericCount === 0 ? null : accumulator.sum / accumulator.numericCount
}
