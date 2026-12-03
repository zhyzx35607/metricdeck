export type MetricThresholdType = 'numeric' | 'percentage-change' | 'missing-data'
export type MetricThresholdDirection = 'above' | 'below'
export type MetricAlertStatus = 'healthy' | 'warning' | 'critical'

export interface MetricThresholdRule {
  metricId: string
  type: MetricThresholdType
  direction?: MetricThresholdDirection
  warning?: number
  critical?: number
  warningAfterMissing?: number
  criticalAfterMissing?: number
}

export interface MetricThresholdResult {
  status: MetricAlertStatus
  reason: string
}

export interface MetricThresholdContext {
  deltaPercent?: number
  missingCount?: number
  unit?: string
}

function numberText(value: number): string {
  return Number(value.toFixed(2)).toLocaleString('en-US')
}

function alertResult(status: MetricAlertStatus, reason: string): MetricThresholdResult {
  return { status, reason }
}

export function evaluateMetricThreshold(
  rule: MetricThresholdRule,
  value: number | null | undefined,
  context: MetricThresholdContext = {}
): MetricThresholdResult {
  if (rule.type === 'missing-data') {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return alertResult('healthy', 'Metric data is available.')
    }

    const missingCount = Math.max(1, context.missingCount ?? 1)
    const warningAfter = rule.warningAfterMissing ?? 1
    const criticalAfter = rule.criticalAfterMissing ?? 3
    if (missingCount >= criticalAfter) {
      return alertResult('critical', `No data for ${missingCount} consecutive readings (critical after ${criticalAfter}).`)
    }
    if (missingCount >= warningAfter) {
      return alertResult('warning', `No data for ${missingCount} consecutive reading${missingCount === 1 ? '' : 's'} (warning after ${warningAfter}).`)
    }
    return alertResult('healthy', `No data for ${missingCount} consecutive reading${missingCount === 1 ? '' : 's'}; warning begins after ${warningAfter}.`)
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return alertResult('warning', 'No numeric value is available to evaluate this threshold.')
  }

  const direction = rule.direction ?? 'above'
  const comparator = direction === 'above' ? 'above' : 'below'
  const isBreached = (observed: number, threshold: number) =>
    direction === 'above' ? observed >= threshold : observed <= threshold

  if (rule.type === 'percentage-change') {
    const delta = context.deltaPercent
    if (typeof delta !== 'number' || !Number.isFinite(delta)) {
      return alertResult('warning', 'No percentage change is available to evaluate this threshold.')
    }

    const observed = direction === 'above' ? delta : Math.abs(Math.min(0, delta))
    const changeLabel = direction === 'above' ? 'increase' : 'decrease'
    if (rule.critical !== undefined && observed >= rule.critical) {
      return alertResult('critical', `${numberText(observed)}% ${changeLabel} meets critical limit of ${numberText(rule.critical)}%.`)
    }
    if (rule.warning !== undefined && observed >= rule.warning) {
      return alertResult('warning', `${numberText(observed)}% ${changeLabel} meets warning limit of ${numberText(rule.warning)}%.`)
    }
    const label = direction === 'above' ? 'increase' : 'decrease'
    return alertResult('healthy', `${numberText(Math.abs(delta))}% change is within configured ${label} thresholds.`)
  }

  const unit = context.unit ? `${context.unit === '%' ? '' : ' '}${context.unit}` : ''
  const observed = `${numberText(value)}${unit}`
  if (rule.critical !== undefined && isBreached(value, rule.critical)) {
    return alertResult('critical', `${observed} is ${comparator} critical threshold ${numberText(rule.critical)}${unit}.`)
  }
  if (rule.warning !== undefined && isBreached(value, rule.warning)) {
    return alertResult('warning', `${observed} is ${comparator} warning threshold ${numberText(rule.warning)}${unit}.`)
  }
  return alertResult('healthy', `${observed} is within configured thresholds.`)
}
