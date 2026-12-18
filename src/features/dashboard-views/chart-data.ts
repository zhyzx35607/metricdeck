export interface ChartDataPoint {
  date: string
  label: string
  value: number | null
}

export interface ChartDataContext {
  metricName: string
  dateColumn?: string
  aggregation: string
  dimensionColumn?: string
  dimensionValue?: string
}

export interface ChartDataTable {
  headers: string[]
  rows: (string | number | null)[][]
}

export function buildChartDataTable(points: readonly ChartDataPoint[], context: ChartDataContext): ChartDataTable {
  return {
    headers: [context.dateColumn || '日期', '数据点', '指标', '数值', '聚合方式', '筛选维度', '筛选值', '数据范围'],
    rows: points.map(point => [
      point.date,
      point.label,
      context.metricName,
      point.value !== null && Number.isFinite(point.value) ? point.value : null,
      context.aggregation,
      context.dimensionColumn || '全部',
      context.dimensionValue || '全部',
      '图表聚合数据（非原始明细）'
    ])
  }
}

export function buildChartDataCsv(table: ChartDataTable): string {
  const records = [table.headers, ...table.rows].map(row => row.map(cell => {
    if (cell === null) return ''
    if (typeof cell === 'number') return Number.isFinite(cell) ? String(cell) : ''
    const text = /^[\s\uFEFF]*[=+\-@]/u.test(cell) ? `'${cell}` : cell
    return /[",\r\n]/u.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }).join(','))
  return `\uFEFF${records.join('\r\n')}`
}
