import { evaluateFormula, type FormulaMetric } from '../formula-builder/formula'
import type { DashboardDataset, KpiMetric } from '../../types/dashboard'

export type DerivedMetricFormat = 'number' | 'currency' | 'percent'

export interface DerivedMetricDefinition {
  id: string
  label: string
  formula: string
  format: DerivedMetricFormat
  scenarioId: string
}

export function withoutDerivedMetrics(source: DashboardDataset): DashboardDataset {
  return {
    ...source,
    kpis: source.kpis.filter(metric => !metric.derivedDefinitionId)
  }
}

export function withDerivedMetrics(
  source: DashboardDataset,
  definitions: DerivedMetricDefinition[]
): DashboardDataset {
  const scenarioDefinitions = definitions.filter(definition => definition.scenarioId === source.id)
  const datasetWithoutDerivedMetrics = withoutDerivedMetrics(source)
  const kpis = [...datasetWithoutDerivedMetrics.kpis]
  const occupiedIds = new Set(kpis.map(metric => metric.id))

  for (const definition of scenarioDefinitions) {
    const result = evaluateFormula(definition.formula, toFormulaMetrics(kpis))
    if (result.error) continue

    const multiplier = definition.format === 'percent' ? 100 : 1
    const id = availableMetricId(definition.id, occupiedIds)
    occupiedIds.add(id)
    kpis.push({
      id,
      derivedDefinitionId: definition.id,
      label: definition.label,
      value: result.value === null ? null : result.value * multiplier,
      unit: definition.format === 'currency' ? '$' : definition.format === 'percent' ? '%' : '',
      decimals: definition.format === 'currency' ? 2 : definition.format === 'percent' ? 1 : 2,
      deltaPercent: result.deltaPercent ?? 0,
      sparkline: result.sparkline.map(value => value === null ? Number.NaN : value * multiplier),
      ...(result.dates.length ? {
        observations: result.dates.map((date, index) => ({
          date,
          value: result.sparkline[index] === null ? null : result.sparkline[index]! * multiplier
        }))
      } : {}),
      accent: '#a78bfa'
    })
  }

  return { ...datasetWithoutDerivedMetrics, kpis }
}

export function toFormulaMetrics(metrics: KpiMetric[]): FormulaMetric[] {
  return metrics.map(({ id, derivedDefinitionId, label, value, sparkline, observations, unit }) => ({
    id: derivedDefinitionId ?? id,
    label,
    value,
    sparkline,
    timeline: observations,
    unit
  }))
}

function availableMetricId(preferredId: string, occupiedIds: Set<string>): string {
  if (!occupiedIds.has(preferredId)) return preferredId
  const baseId = `derived-result-${preferredId}`
  let id = baseId
  let suffix = 2
  while (occupiedIds.has(id)) id = `${baseId}-${suffix++}`
  return id
}
