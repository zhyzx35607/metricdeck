export type CsvRecord = Record<string, string>
export type Aggregation = 'sum' | 'count' | 'average'
export type ReportingPeriod = 7 | 30 | 90

export interface CsvTable {
  headers: string[]
  rows: CsvRecord[]
}

export interface TrendPoint {
  label: string
  value: number
}

export interface MetricSummary {
  currentValue: number
  previousValue: number | null
  changePercent: number | null
  currentLabel: string
  previousLabel: string
  trend: TrendPoint[]
}

export function parseCsv(text: string): CsvTable {
  const records = readCsvRecords(text.replace(/^\uFEFF/, ''))
    .filter((record) => record.some((value) => value.trim() !== ''))
  const sourceHeaders = records.shift()
  if (!sourceHeaders?.length) throw new Error('CSV 文件为空。')

  const headers = uniqueHeaders(sourceHeaders)
  if (headers.length === 0) throw new Error('CSV 文件需要包含表头。')
  const rows = records.map((record) => Object.fromEntries(
    headers.map((header, index) => [header, (record[index] ?? '').trim()])
  ))
  if (rows.length === 0) throw new Error('CSV 文件至少需要一行数据。')
  return { headers, rows }
}

export function numericColumns(table: CsvTable): string[] {
  return table.headers.filter((header) => {
    const values = table.rows.map((row) => row[header] ?? '').filter((value) => value !== '')
    if (values.length === 0) return false
    const numericCount = values.filter((value) => numericValue(value) !== null).length
    return numericCount > 0 && numericCount / values.length >= 0.8
  })
}

export function dateColumns(table: CsvTable): string[] {
  return table.headers.filter((header) => {
    const values = table.rows.map((row) => row[header] ?? '').filter((value) => value !== '')
    if (values.length === 0) return false
    const validDates = values.filter((value) => dateValue(value) !== null).length
    return validDates > 0 && validDates / values.length >= 0.8
  })
}

export function summarizeMetric(
  table: CsvTable,
  dateColumn: string,
  measureColumn: string,
  aggregation: Aggregation,
  period: ReportingPeriod
): MetricSummary | null {
  const datedRows = table.rows.flatMap((row) => {
    const date = dateValue(row[dateColumn] ?? '')
    const value = numericValue(row[measureColumn] ?? '')
    return date === null || value === null ? [] : [{ date, value }]
  })
  const maxDate = table.rows.reduce<number | null>((latest, row) => {
    const date = dateValue(row[dateColumn] ?? '')
    return date === null ? latest : Math.max(latest ?? date, date)
  }, null)
  if (!datedRows.length || maxDate === null) return null
  const durationDays = period
  const currentEnd = maxDate
  const currentStart = addDays(currentEnd, -(durationDays - 1))
  const previousEnd = addDays(currentStart, -1)
  const previousStart = addDays(previousEnd, -(durationDays - 1))
  const currentRows = datedRows.filter(({ date }) => date >= currentStart && date <= currentEnd)
  const previousRows = datedRows.filter(({ date }) => date >= previousStart && date <= previousEnd)
  const currentValue = aggregate(currentRows.map(({ value }) => value), aggregation) ?? 0
  const previousValue = aggregate(previousRows.map(({ value }) => value), aggregation)
  const changePercent = previousValue === null || previousValue === 0
    ? null
    : ((currentValue - previousValue) / Math.abs(previousValue)) * 100
  const currentLabel = `当前 ${period} 天 · ${formatRange(currentStart, currentEnd)}`
  const previousLabel = `对比 ${period} 天 · ${formatRange(previousStart, previousEnd)}`

  return {
    currentValue,
    previousValue,
    changePercent,
    currentLabel,
    previousLabel,
    trend: makeTrend(currentRows, aggregation, durationDays)
  }
}

export function numericValue(raw: string): number | null {
  const normalized = raw.trim().replace(/[,$£€¥%\s]/g, '')
  if (!normalized) return null
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

export function dateValue(raw: string): number | null {
  const value = raw.trim()
  if (!value || /^[-+]?\d+(\.\d+)?$/.test(value)) return null
  const isIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(value)
  const parsed = Date.parse(value)
  if (!Number.isFinite(parsed)) return null
  const date = new Date(parsed)
  if (isIsoDate && date.toISOString().slice(0, 10) !== value) return null
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

function readCsvRecords(text: string): string[][] {
  const records: string[][] = []
  let record: string[] = []
  let value = ''
  let inQuotes = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]!
    if (character === '"') {
      if (inQuotes && text[index + 1] === '"') {
        value += '"'
        index += 1
      } else {
        inQuotes = !inQuotes
      }
    } else if (character === ',' && !inQuotes) {
      record.push(value)
      value = ''
    } else if ((character === '\n' || character === '\r') && !inQuotes) {
      record.push(value)
      records.push(record)
      record = []
      value = ''
      if (character === '\r' && text[index + 1] === '\n') index += 1
    } else {
      value += character
    }
  }

  if (value.length > 0 || record.length > 0) {
    record.push(value)
    records.push(record)
  }
  if (inQuotes) throw new Error('CSV 中有引号未闭合。')
  return records
}

function uniqueHeaders(source: string[]): string[] {
  const seen = new Map<string, number>()
  return source.map((header, index) => {
    const name = header.trim() || `第 ${index + 1} 列`
    const count = (seen.get(name) ?? 0) + 1
    seen.set(name, count)
    return count === 1 ? name : `${name} ${count}`
  })
}

function aggregate(values: number[], aggregation: Aggregation): number | null {
  if (values.length === 0) return null
  if (aggregation === 'count') return values.length
  const sum = values.reduce((total, value) => total + value, 0)
  return aggregation === 'sum' ? sum : sum / values.length
}

function makeTrend(
  rows: Array<{ date: number; value: number }>,
  aggregation: Aggregation,
  durationDays: number
): TrendPoint[] {
  const monthly = durationDays > 45
  const buckets = new Map<string, number[]>()
  for (const row of rows) {
    const date = new Date(row.date)
    const key = monthly
      ? `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
      : `${keyDate(date)}`
    const values = buckets.get(key) ?? []
    values.push(row.value)
    buckets.set(key, values)
  }
  return [...buckets.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, values]) => ({ label: monthly ? formatMonth(key) : formatDay(key), value: aggregate(values, aggregation) ?? 0 }))
}

function keyDate(date: Date): string {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

function formatDay(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function formatMonth(key: string): string {
  return new Date(`${key}-01T00:00:00Z`).toLocaleDateString('zh-CN', { month: 'short', year: 'numeric', timeZone: 'UTC' })
}

function formatRange(start: number, end: number): string {
  const options: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }
  const startDate = new Date(start).toLocaleDateString('zh-CN', options)
  const endDate = new Date(end).toLocaleDateString('zh-CN', options)
  return start === end ? startDate : `${startDate} 至 ${endDate}`
}

function addDays(timestamp: number, days: number): number {
  return timestamp + days * 86_400_000
}
