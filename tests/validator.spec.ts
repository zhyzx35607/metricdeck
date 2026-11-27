import { describe, expect, it } from 'vitest'
import { SCENARIO_PRESETS, cloneScenarioDataset } from '../src/data/presets'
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
