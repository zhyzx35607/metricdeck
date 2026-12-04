import { dateValue, numericValue, type CsvRecord, type CsvTable } from '../csv-scorecards/data'

export interface SegmentContribution {
  dimension: string
  value: string
  currentValue: number
  previousValue: number
  change: number
  /** Additive amount this segment contributes to the overall metric change. */
  contribution: number
  /** Share of the overall change, or null when the overall change is zero. */
  contributionPercent: number | null
  currentRows: CsvRecord[]
  previousRows: CsvRecord[]
}

export interface SegmentChangeAnalysis {
  currentPeriod: string
  previousPeriod: string
  currentTotal: number
  previousTotal: number
  totalChange: number
  segments: SegmentContribution[]
}

/** Return the available calendar months for a date column in chronological order. */
export function discoverPeriods(table: CsvTable, dateColumn: string): string[] {
  const periods = new Set<string>()
  for (const row of table.rows) {
    const timestamp = dateValue(row[dateColumn] ?? '')
    if (timestamp === null) continue
    const date = new Date(timestamp)
    periods.add(`${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  return [...periods].sort()
}

/** Compare additive sums for two calendar months and attribute the difference by dimension. */
export function compareSegmentChanges(
  table: CsvTable,
  dateColumn: string,
  measureColumn: string,
  dimension: string,
  currentPeriod: string,
  previousPeriod: string
): SegmentChangeAnalysis {
  const current = new Map<string, { value: number; rows: CsvRecord[] }>()
  const previous = new Map<string, { value: number; rows: CsvRecord[] }>()

  for (const row of table.rows) {
    const timestamp = dateValue(row[dateColumn] ?? '')
    const value = numericValue(row[measureColumn] ?? '')
    if (timestamp === null || value === null) continue
    const date = new Date(timestamp)
    const period = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
    const target = period === currentPeriod ? current : period === previousPeriod ? previous : null
    if (!target) continue

    const segment = row[dimension]?.trim() || '(blank)'
    const entry = target.get(segment) ?? { value: 0, rows: [] }
    entry.value += value
    entry.rows.push(row)
    target.set(segment, entry)
  }

  const currentTotal = sumValues(current)
  const previousTotal = sumValues(previous)
  const totalChange = currentTotal - previousTotal
  const segments = [...new Set([...current.keys(), ...previous.keys()])]
    .map((segment): SegmentContribution => {
      const currentEntry = current.get(segment)
      const previousEntry = previous.get(segment)
      const currentValue = currentEntry?.value ?? 0
      const previousValue = previousEntry?.value ?? 0
      const change = currentValue - previousValue
      return {
        dimension,
        value: segment,
        currentValue,
        previousValue,
        change,
        contribution: change,
        contributionPercent: totalChange === 0 ? null : (change / totalChange) * 100,
        currentRows: currentEntry?.rows ?? [],
        previousRows: previousEntry?.rows ?? []
      }
    })
    .sort((left, right) => Math.abs(right.change) - Math.abs(left.change) || left.value.localeCompare(right.value))

  return { currentPeriod, previousPeriod, currentTotal, previousTotal, totalChange, segments }
}

function sumValues(entries: Map<string, { value: number }>): number {
  return [...entries.values()].reduce((total, entry) => total + entry.value, 0)
}
