import type { MetricAnnotation } from '../features/metric-alerts/annotations'
import type { MetricThresholdRule } from '../features/metric-alerts/thresholds'
import type { BusinessEventState } from '../features/business-event-annotations/events'
import type { TrendGoalConfig } from '../features/chart-goal-lines/goalLines'

export type ScaleMode = 'fit' | 'fill' | 'scroll'
export type ThemeMode = 'cyber-dark' | 'clean-light' | 'emerald-ops' | 'amber-industrial'
export type AlertSeverity = 'critical' | 'warning' | 'info'
export type ScenarioId = 'smart-campus' | 'ai-compute' | 'supply-chain' | 'finance' | 'agent-eval' | 'revenue-example'

export interface KpiMetric {
  id: string
  label: string
  value: number | null
  unit: string
  aggregation?: 'sum' | 'count' | 'average'
  decimals?: number
  deltaPercent: number
  inverseTrend?: boolean
  sparkline: number[]
  accent?: string
  cumulative?: boolean
  observations?: Array<{ date: string; value: number | null }>
  derivedDefinitionId?: string
  detailContext?: string
}

export interface RoseSectorItem {
  id: string
  name: string
  value: number
  unit: string
  color: string
  description?: string
}

export interface TrendPoint {
  timestamp: string
  primary: number
  secondary: number
}

export interface TrendSeriesConfig {
  title: string
  subtitle: string
  primaryLabel: string
  primaryUnit: string
  secondaryLabel: string
  secondaryUnit: string
  warningThreshold: number
  points: TrendPoint[]
  goalLine?: TrendGoalConfig
}

export interface SpatialCellMetric {
  label: string
  value: string
  status?: 'optimal' | 'elevated' | 'critical'
}

export interface SpatialCell {
  id: string
  code: string
  name: string
  zone: string
  utilization: number // 0 - 100
  loadValue: number
  loadUnit: string
  capacityLabel: string
  subMetrics: SpatialCellMetric[]
}

export interface AlertEvent {
  id: string
  time: string
  severity: AlertSeverity
  source: string
  message: string
  acknowledged?: boolean
}

export interface DashboardDataset {
  id: ScenarioId | string
  title: string
  subtitle: string
  organizationTag: string
  updatedAt: string
  kpis: KpiMetric[]
  roseTitle: string
  roseSubtitle: string
  roseSectors: RoseSectorItem[]
  trend: TrendSeriesConfig
  spatialTitle: string
  spatialSubtitle: string
  spatialColumns: number
  spatialCells: SpatialCell[]
  alertsTitle: string
  alerts: AlertEvent[]
  metricThresholds?: MetricThresholdRule[]
  annotations?: MetricAnnotation[]
  businessEvents?: BusinessEventState
  advanced?: AdvancedCharts
}

export interface ScaleTransformResult {
  scaleX: number
  scaleY: number
  offsetX: number
  offsetY: number
  width: number
  height: number
  mode: ScaleMode
}

export interface FlowLink { from: string; to: string; weight: number }
export interface RadarSeries { name: string; color: string; values: number[] }
export interface TraceSpan { name: string; start: number; duration: number; depth: number }
export interface ServiceNode { id: string; health: number }
export interface Distribution { name: string; samples: number[] }
export interface GaugeReading { name: string; value: number; threshold: number }
export interface AdvancedCharts {
  flows: FlowLink[]
  dimensions: string[]
  series: RadarSeries[]
  spans: TraceSpan[]
  nodes: ServiceNode[]
  edges: FlowLink[]
  distributions: Distribution[]
  gauges: GaugeReading[]
}
