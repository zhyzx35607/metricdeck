import { describe, expect, it } from 'vitest'
import { evaluateMetricThreshold, type MetricThresholdRule } from '../src/features/metric-alerts/thresholds'

describe('metric threshold evaluation', () => {
  it('reports numeric warning and critical breaches with the configured reason, then clears', () => {
    const rule: MetricThresholdRule = {
      metricId: 'load', type: 'numeric', direction: 'above', warning: 80, critical: 95
    }

    expect(evaluateMetricThreshold(rule, 84, { unit: '%' })).toEqual({
      status: 'warning', reason: '84% is above warning threshold 80%.'
    })
    expect(evaluateMetricThreshold(rule, 96, { unit: '%' }).status).toBe('critical')
    expect(evaluateMetricThreshold(rule, 70, { unit: '%' }).status).toBe('healthy')
  })

  it('checks percentage increases and drops against their respective magnitudes', () => {
    const rule: MetricThresholdRule = {
      metricId: 'conversion', type: 'percentage-change', direction: 'below', warning: 5, critical: 10
    }

    expect(evaluateMetricThreshold(rule, 100, { deltaPercent: -7 }).status).toBe('warning')
    expect(evaluateMetricThreshold(rule, 100, { deltaPercent: -12 }).reason).toContain('12% decrease')
    expect(evaluateMetricThreshold(rule, 100, { deltaPercent: 7 }).status).toBe('healthy')
  })

  it('raises missing-data levels by consecutive readings and clears when data returns', () => {
    const rule: MetricThresholdRule = {
      metricId: 'availability', type: 'missing-data', warningAfterMissing: 1, criticalAfterMissing: 3
    }

    expect(evaluateMetricThreshold(rule, null, { missingCount: 2 }).status).toBe('warning')
    expect(evaluateMetricThreshold(rule, undefined, { missingCount: 3 }).status).toBe('critical')
    expect(evaluateMetricThreshold(rule, 99.8).status).toBe('healthy')
  })
})
