export interface IndexedTrendObservation {
  /** 可比较的日期或时间标签。 */
  date: string
  /** 原始指标值；没有观测时为 null。 */
  value: number | null
}

export interface IndexedTrendSeries {
  id: string
  label: string
  unit: string
  observations: IndexedTrendObservation[]
}

export interface IndexedTrendPoint {
  date: string
  /** 相对基准值，基准日为 100；不可绘制时为 null。 */
  value: number | null
  /** 对应的原始指标值，供悬停提示使用。 */
  originalValue: number | null
}

export interface IndexedTrendSeriesResult {
  id: string
  label: string
  unit: string
  baselineValue: number | null
  unavailableReason: string | null
  points: IndexedTrendPoint[]
}

export interface IndexedTrendResult {
  baselineDate: string
  dates: string[]
  series: IndexedTrendSeriesResult[]
}

/**
 * 将多条不同单位的序列按同一日期归一到 100。
 * 未指定基准日时使用最早共同观测日；无共同日时采用最早日期并说明缺失原因。
 * 基准值缺失或为零时返回明确原因，并为该序列提供空走势，避免画出误导线条。
 */
export function indexTrendSeries(
  series: IndexedTrendSeries[],
  baselineDate?: string
): IndexedTrendResult {
  const dates = [...new Set(series.flatMap(({ observations }) => observations.map(({ date }) => date)))].sort()
  const observationsBySeries = series.map(({ observations }) =>
    new Map(observations.map(({ date, value }) => [date, finiteValue(value)]))
  )
  const earliestCommonDate = dates.find((date) =>
    observationsBySeries.length > 0 && observationsBySeries.every((observations) => {
      const value = observations.get(date)
      return value !== null && value !== undefined
    })
  )
  const effectiveBaselineDate = baselineDate ?? earliestCommonDate ?? dates[0] ?? ''
  const indexedSeries = series.map(({ id, label, unit }, index) => {
    const observationsByDate = observationsBySeries[index]!
    const baselineValue = observationsByDate.get(effectiveBaselineDate) ?? null
    const unavailableReason = baselineValue === null
      ? '基准日缺少有效数据，无法比较'
      : baselineValue === 0
        ? '基准值为零，无法比较'
        : null

    return {
      id,
      label,
      unit,
      baselineValue,
      unavailableReason,
      points: dates.map((date) => {
        const originalValue = observationsByDate.get(date) ?? null
        const indexedValue = unavailableReason || originalValue === null
          ? null
          : (originalValue / baselineValue!) * 100

        return {
          date,
          value: indexedValue !== null && Number.isFinite(indexedValue) ? indexedValue : null,
          originalValue
        }
      })
    }
  })

  return { baselineDate: effectiveBaselineDate, dates, series: indexedSeries }
}

function finiteValue(value: number | null): number | null {
  return value !== null && Number.isFinite(value) ? value : null
}
