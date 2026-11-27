export type ScaleMode = 'fit' | 'fill' | 'scroll'
export type ThemeMode = 'cyber-dark' | 'clean-light'
export type AlertSeverity = 'critical' | 'warning' | 'info'
export type ScenarioId = 'smart-campus' | 'ai-compute' | 'supply-chain'

export interface KpiMetric {
  id: string
  label: string
  value: number
  unit: string
  decimals?: number
  deltaPercent: number
  inverseTrend?: boolean
  sparkline: number[]
  accent?: string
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
