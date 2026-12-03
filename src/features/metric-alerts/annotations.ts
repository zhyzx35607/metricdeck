export interface MetricAnnotation {
  id: string
  timestamp: string
  author: string
  text: string
  color: string
  metricId?: string
  chartId?: string
}

const csvCell = (value: string | undefined): string =>
  `"${(value ?? '').replaceAll('"', '""')}"`

export function exportAnnotationsCsv(annotations: readonly MetricAnnotation[]): string {
  const header = ['timestamp', 'author', 'text', 'color', 'metricId', 'chartId']
  const rows = annotations.map(annotation => [
    annotation.timestamp,
    annotation.author,
    annotation.text,
    annotation.color,
    annotation.metricId,
    annotation.chartId
  ])
  return [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')
}
