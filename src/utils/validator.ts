import type { DashboardDataset, ScenarioId } from '../types/dashboard'
import { isRecord, repairDashboard } from './schemaAutoFix'

export interface ValidationResult {
  valid: boolean
  errors: string[]
  data?: DashboardDataset
}

/** Diagnose and repair using the same field rules, so repairs can always be validated again. */
export function validateDashboardJson(input: unknown): ValidationResult {
  let value = input
  if (typeof input === 'string') {
    try { value = JSON.parse(input) }
    catch { return { valid: false, errors: ['JSON Parse Error: Invalid JSON syntax.'] } }
  }
  if (!isRecord(value)) return { valid: false, errors: ['Root payload must be a JSON object.'] }
  const { data, changes } = repairDashboard(value)
  const errors = changes.filter(message => value.advanced !== undefined || !message.startsWith('advanced:'))
  return errors.length ? { valid: false, errors } : { valid: true, errors, data }
}

export function diagnoseAndRepair(input: unknown, scenario?: ScenarioId) {
  return { diagnostics: validateDashboardJson(input), ...repairDashboard(input, scenario) }
}
