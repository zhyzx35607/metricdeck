import { describe, expect, it } from 'vitest'
import { SCENARIO_PRESETS, cloneScenarioDataset } from '../src/data/presets'
import { evaluateMetricThreshold, type MetricThresholdRule } from '../src/features/metric-alerts/thresholds'
import { validateDashboardJson } from '../src/utils/validator'

describe('Dashboard JSON Schema validator & presets', () => {
  it('validates all 3 built-in industry presets with zero errors', () => {
    for (const key of Object.keys(SCENARIO_PRESETS) as Array<keyof typeof SCENARIO_PRESETS>) {
      const result = validateDashboardJson(SCENARIO_PRESETS[key])
      expect(result.valid).toBe(true)
      expect(result.errors).toEqual([])
      expect(result.data?.id).toBe(key)
    }
  })

  it('rejects malformed JSON syntax with diagnostic error', () => {
    const result = validateDashboardJson('{ "id": "broken", ')
    expect(result.valid).toBe(false)
    expect(result.errors[0]).toContain('JSON Parse Error')
  })

  it('preserves explicitly missing metric observations when restoring saved JSON', () => {
    const data = cloneScenarioDataset('revenue-example')
    data.kpis[0]!.observations = Array.from({ length: 7 }, (_, index) => ({
      date: `2026-12-${String(index + 1).padStart(2, '0')}`,
      value: null
    }))

    const restored = validateDashboardJson(JSON.stringify(data))

    expect(restored.valid).toBe(true)
    expect(restored.errors).toEqual([])
    expect(restored.data?.kpis[0]?.observations).toEqual(data.kpis[0]?.observations)
  })

  it('preserves threshold bounds and legacy alert rules when restoring saved JSON', () => {
    const data = cloneScenarioDataset('revenue-example')
    const metricId = data.kpis[0]!.id
    const rules: MetricThresholdRule[] = [
      { metricId, type: 'numeric', lowerBound: 700000, upperBound: 710000 },
      { metricId, type: 'numeric', lowerBound: 730000 },
      { metricId, type: 'numeric', upperBound: 0 },
      { metricId, type: 'numeric' },
      { metricId, type: 'numeric', direction: 'above', warning: 710000, critical: 800000 },
      { metricId, type: 'percentage-change', direction: 'below', warning: 5, critical: 10 },
      { metricId, type: 'missing-data', warningAfterMissing: 2, criticalAfterMissing: 4 }
    ]
    for (const rule of rules) {
      data.metricThresholds = [rule]
      const restored = validateDashboardJson(JSON.stringify(data))
      expect(restored.valid).toBe(true)
      expect(restored.data?.metricThresholds).toEqual([rule])
      const context = { deltaPercent: -8, missingCount: 3, unit: '$' }
      expect(evaluateMetricThreshold(restored.data!.metricThresholds![0]!, data.kpis[0]!.value, context))
        .toEqual(evaluateMetricThreshold(rule, data.kpis[0]!.value, context))
    }
  })

  it('rejects out-of-range spatial utilization (>100) and invalid alert severity', () => {
    const broken = cloneScenarioDataset('smart-campus')
    broken.spatialCells[0]!.utilization = 140
    broken.alerts[0]!.severity = 'unknown' as never

    const result = validateDashboardJson(JSON.stringify(broken))
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('utilization'))).toBe(true)
    expect(result.errors.some((e) => e.includes('severity'))).toBe(true)
  })

  it('rejects trend series with fewer than 2 points', () => {
    const broken = cloneScenarioDataset('ai-compute')
    broken.trend.points = [broken.trend.points[0]!]
    const result = validateDashboardJson(broken)
    expect(result.valid).toBe(false)
    expect(result.errors.some((e) => e.includes('trend.points'))).toBe(true)
  })
})
