import { dateValue, numericValue } from '../csv-scorecards/data'
import type { CsvTable } from '../csv-scorecards/data'
import type { GoalPeriod, MetricAggregation } from '../metric-goals/data/goal'

export interface CsvTargetPeriodValues {
  asOfDate: string
  values: Record<GoalPeriod, number | null>
}

export function calculateCsvTargetPeriodValues(
  table: CsvTable,
  dateColumn: string,
  measureColumn: string,
  aggregation: MetricAggregation
): CsvTargetPeriodValues | null {
  const datedValues = table.rows.flatMap(row => {
    const date = dateValue(row[dateColumn] ?? '')
    const value = numericValue(row[measureColumn] ?? '')
    return date === null ? [] : [{ date, value }]
  })
  if (!datedValues.length) return null

  const latestDate = Math.max(...datedValues.map(item => item.date))
  const asOfDate = new Date(latestDate).toISOString().slice(0, 10)
  return {
    asOfDate,
    values: {
      week: aggregatePeriod(datedValues, latestDate, 'week', aggregation),
      month: aggregatePeriod(datedValues, latestDate, 'month', aggregation)
    }
  }
}

function aggregatePeriod(
  records: Array<{ date: number; value: number | null }>,
  asOf: number,
  period: GoalPeriod,
  aggregation: MetricAggregation
): number | null {
  const date = new Date(asOf)
  let start: number
  let end: number
  if (period === 'month') {
    start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)
    end = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1)
  } else {
    const daysSinceMonday = (date.getUTCDay() + 6) % 7
    start = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - daysSinceMonday)
    end = start + 7 * 86_400_000
  }

  const values = records.flatMap(record =>
    record.date >= start && record.date < end && record.value !== null ? [record.value] : []
  )
  if (!values.length) return null
  if (aggregation === 'count') return values.length
  const sum = values.reduce((total, value) => total + value, 0)
  return aggregation === 'average' ? sum / values.length : sum
}
