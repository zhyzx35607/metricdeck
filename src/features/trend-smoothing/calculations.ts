import { dateValue, numericValue, type CsvTable } from '../csv-scorecards/data'

export type DailyAggregation = 'sum' | 'count'
export type MovingAverageWindow = 7 | 30
export type MissingDatePolicy = 'leave' | 'zero'

export interface DailyTrendPoint {
  /** 按 UTC 日历日归一化的日期。 */
  date: string
  /** 当日汇总值；没有有效观测时为 null。 */
  value: number | null
}

export interface SmoothedTrendPoint extends DailyTrendPoint {
  movingAverage: number | null
  /** 当前移动平均分母中实际参与计算的日数。 */
  daysIncluded: number
}

/** 按日期汇总 CSV 观测，并为日期范围内没有记录的日子保留 null。 */
export function aggregateDailyTrend(
  table: CsvTable,
  dateColumn: string,
  measureColumn: string,
  aggregation: DailyAggregation
): DailyTrendPoint[] {
  const buckets = new Map<string, { sum: number; count: number }>()

  for (const row of table.rows) {
    const timestamp = dateValue(row[dateColumn] ?? '')
    const value = numericValue(row[measureColumn] ?? '')
    if (timestamp === null || value === null) continue

    const date = new Date(timestamp).toISOString().slice(0, 10)
    const bucket = buckets.get(date) ?? { sum: 0, count: 0 }
    bucket.sum += value
    bucket.count += 1
    buckets.set(date, bucket)
  }

  const dates = [...buckets.keys()].sort()
  if (dates.length === 0) return []

  const first = Date.parse(`${dates[0]}T00:00:00Z`)
  const last = Date.parse(`${dates[dates.length - 1]}T00:00:00Z`)
  const points: DailyTrendPoint[] = []
  for (let timestamp = first; timestamp <= last; timestamp += 86_400_000) {
    const date = new Date(timestamp).toISOString().slice(0, 10)
    const bucket = buckets.get(date)
    points.push({
      date,
      value: bucket ? (aggregation === 'count' ? bucket.count : bucket.sum) : null
    })
  }
  return points
}

/** 给逐日趋势添加尾随移动平均；缺日按所选口径留空或以零参与。 */
export function addMovingAverage(
  points: DailyTrendPoint[],
  window: MovingAverageWindow,
  missingDatePolicy: MissingDatePolicy
): SmoothedTrendPoint[] {
  if (points.length === 0) return []

  const byDate = new Map(points.map((point) => [point.date, point.value]))
  const dates = [...byDate.keys()].filter((date) => dateValue(date) !== null).sort()
  if (dates.length === 0) return []

  const first = dateValue(dates[0]!)!
  const last = dateValue(dates[dates.length - 1]!)!
  const values: Array<number | null> = []
  const normalizedDates: string[] = []
  for (let timestamp = first; timestamp <= last; timestamp += 86_400_000) {
    const date = new Date(timestamp).toISOString().slice(0, 10)
    normalizedDates.push(date)
    values.push(byDate.get(date) ?? null)
  }

  return normalizedDates.map((date, index) => {
    const start = Math.max(0, index - window + 1)
    const slice = values.slice(start, index + 1)
    const observed = slice.filter((value): value is number => value !== null && Number.isFinite(value))
    const daysIncluded = missingDatePolicy === 'zero' ? slice.length : observed.length
    const total = missingDatePolicy === 'zero'
      ? slice.reduce((sum, value) => sum + (value !== null && Number.isFinite(value) ? value : 0), 0)
      : observed.reduce((sum, value) => sum + value, 0)
    const original = byDate.get(date)

    return {
      date,
      value: original !== null && original !== undefined && Number.isFinite(original) ? original : null,
      movingAverage: daysIncluded === 0 ? null : total / daysIncluded,
      daysIncluded
    }
  })
}
