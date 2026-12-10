import { describe, expect, it } from 'vitest'
import { evaluateFormula, type FormulaMetric } from '../src/features/formula-builder/formula'
import { withDerivedMetrics } from '../src/features/derived-metrics/metrics'
import { SCENARIO_PRESETS } from '../src/data/presets'

const metrics: FormulaMetric[] = [
  { id: 'gross-revenue', label: 'Gross revenue', value: 1200, sparkline: [800, 1000, 1200], unit: '$' },
  { id: 'completed-orders', label: 'Completed orders', value: 30, sparkline: [20, 25, 30], unit: 'orders' },
  { id: 'refunds', label: 'Refunds', value: 6, sparkline: [2, 5, 6], unit: 'orders' }
]

describe('formula builder evaluation', () => {
  it('evaluates precedence and parentheses, with period-over-period values', () => {
    const result = evaluateFormula('({gross-revenue} - {refunds}) / {completed-orders}', metrics)

    expect(result.error).toBeNull()
    expect(result.value).toBe(39.8)
    expect(result.sparkline).toEqual([39.9, 39.8, 39.8])
    expect(result.previousValue).toBe(39.8)
    expect(result.deltaPercent).toBeCloseTo(0)
    expect(result.dependencies).toEqual(['gross-revenue', 'refunds', 'completed-orders'])
  })

  it('provides numerator and denominator details for a percentage formula', () => {
    const result = evaluateFormula('percent({refunds}, {completed-orders})', metrics)

    expect(result.value).toBe(0.2)
    expect(result.numerator).toEqual({ label: 'Refunds', value: 6 })
    expect(result.denominator).toEqual({ label: 'Completed orders', value: 30 })
  })

  it('shows the component values for compound ratios and preserves missing periods', () => {
    const result = evaluateFormula('({gross-revenue} - {refunds}) / {completed-orders}', metrics)
    const withGap = metrics.map(metric => metric.id === 'refunds'
      ? { ...metric, value: null, sparkline: [2, null, 6] }
      : metric)
    const missing = evaluateFormula('percent({refunds}, {completed-orders})', withGap)

    expect(result.numerator).toEqual({ label: '(Gross revenue - Refunds)', value: 1194 })
    expect(result.denominator).toEqual({ label: 'Completed orders', value: 30 })
    expect(missing.value).toBeNull()
    expect(missing.sparkline).toEqual([0.1, null, 0.2])
  })

  it('propagates missing values and division by zero, and reports invalid references', () => {
    const zeroOrders = metrics.map(metric => metric.id === 'completed-orders'
      ? { ...metric, value: 0, sparkline: [0, 0, 0] }
      : metric)
    const missing = evaluateFormula('{gross-revenue} / {completed-orders}', zeroOrders)
    const unknown = evaluateFormula('{missing}', metrics)

    expect(missing.value).toBeNull()
    expect(missing.sparkline).toEqual([null, null, null])
    expect(unknown.error).toContain('未知指标')
    expect(unknown.dependencies).toEqual(['missing'])
  })

  it('aligns dated observations and preserves missing and zero-denominator periods', () => {
    const datedMetrics: FormulaMetric[] = [
      {
        id: 'visitors', label: 'Visitors', value: 100, sparkline: [0, 100], unit: 'people',
        timeline: [
          { date: '2025-03-02', value: 100 },
          { date: '2025-03-01', value: 0 },
          { date: '2025-03-03', value: 100 }
        ]
      },
      {
        id: 'orders', label: 'Orders', value: 8, sparkline: [20, 8], unit: 'orders',
        timeline: [
          { date: '2025-03-03', value: 8 },
          { date: '2025-03-01', value: 20 }
        ]
      }
    ]
    const result = evaluateFormula('percent({orders}, {visitors})', datedMetrics)

    expect(result.dates).toEqual(['2025-03-01', '2025-03-02', '2025-03-03'])
    expect(result.sparkline).toEqual([null, null, 0.08])
  })

  it('keeps undated operands missing when mixed with dated inputs', () => {
    const mixed = [
      { ...metrics[1]!, id: 'completed-orders' },
      { id: 'visitors', label: 'Visitors', value: 100, sparkline: [50, 100], unit: 'people', timeline: [
        { date: '2025-03-01', value: 50 },
        { date: '2025-03-02', value: 100 }
      ] }
    ]
    const result = evaluateFormula('{completed-orders} / {visitors}', mixed)

    expect(result.dates).toEqual(['2025-03-01', '2025-03-02'])
    expect(result.sparkline).toEqual([null, null])
  })

  it('calculates conversion rate and average order value from the revenue example data', () => {
    const dashboard = SCENARIO_PRESETS['revenue-example']
    const calculated = withDerivedMetrics(dashboard, [
      { id: 'conversion', label: '转化率', formula: 'percent({metric-orders}, {metric-visitors})', format: 'percent', scenarioId: dashboard.id },
      { id: 'average-order-value', label: '客单价', formula: '{metric-revenue} / {metric-orders}', format: 'currency', scenarioId: dashboard.id }
    ])
    const conversion = calculated.kpis.find(metric => metric.derivedDefinitionId === 'conversion')!
    const averageOrderValue = calculated.kpis.find(metric => metric.derivedDefinitionId === 'average-order-value')!

    expect(conversion.value).toBe(8)
    expect(averageOrderValue.value).toBe(90)
    expect(conversion.observations?.map(item => item.date)).toEqual(averageOrderValue.observations?.map(item => item.date))
    expect(conversion.observations?.at(-1)?.value).toBe(8)
    expect(averageOrderValue.observations?.at(-1)?.value).toBe(90)
  })
})
