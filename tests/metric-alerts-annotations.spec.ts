import { describe, expect, it } from 'vitest'
import { exportAnnotationsCsv, type MetricAnnotation } from '../src/features/metric-alerts/annotations'

describe('metric annotations export', () => {
  it('exports timestamped attribution and safely quotes annotation text', () => {
    const annotations: MetricAnnotation[] = [{
      id: 'launch-1',
      timestamp: '2026-12-03T10:15:00.000Z',
      author: 'Ops, Lead',
      text: 'Launch "North"\nregion',
      color: '#22d3ee',
      metricId: 'kpi-power'
    }]

    expect(exportAnnotationsCsv(annotations)).toBe(
      '"timestamp","author","text","color","metricId","chartId"\r\n' +
      '"2026-12-03T10:15:00.000Z","Ops, Lead","Launch ""North""\nregion","#22d3ee","kpi-power",""'
    )
  })
})
