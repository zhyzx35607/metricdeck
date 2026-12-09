<template>
  <section class="threshold-settings" aria-label="指标阈值设置">
    <h3>指标阈值</h3>
    <div v-for="metric in metrics" :key="metric.id" class="threshold-row">
      <div class="threshold-heading">
        <strong>{{ metric.label }}</strong>
        <button
          v-if="rules.some(rule => rule.metricId === metric.id)"
          type="button"
          class="threshold-delete"
          :aria-label="`删除${metric.label}阈值`"
          :data-testid="`threshold-delete-${metric.id}`"
          @click="deleteRule(metric.id)"
        >删除</button>
      </div>
      <label>
        规则
        <select :value="ruleFor(metric.id).type" :aria-label="`${metric.label} 阈值规则`" @change="update(metric.id, { type: ($event.target as HTMLSelectElement).value as MetricThresholdType })">
          <option value="numeric">数值</option>
          <option value="percentage-change">变化百分比</option>
          <option value="missing-data">数据缺失</option>
        </select>
      </label>
      <label v-if="ruleFor(metric.id).type === 'percentage-change' || isLegacyNumericRule(metric.id)">
        方向
        <select :value="ruleFor(metric.id).direction ?? 'above'" :aria-label="`${metric.label} 阈值方向`" @change="update(metric.id, { direction: ($event.target as HTMLSelectElement).value as MetricThresholdDirection })">
          <option value="above">高于</option>
          <option value="below">低于</option>
        </select>
      </label>
      <label v-if="ruleFor(metric.id).type === 'numeric'">
        下限 ({{ metric.unit }})
        <input
          type="number"
          step="any"
          :max="ruleFor(metric.id).upperBound"
          :value="boundValue(ruleFor(metric.id), 'lowerBound')"
          :aria-label="`${metric.label} 下限`"
          :data-testid="`threshold-lower-${metric.id}`"
          @input="setBound(metric.id, 'lowerBound', $event)"
        />
      </label>
      <label v-else>
        预警 {{ ruleFor(metric.id).type === 'missing-data' ? '缺失次数' : ruleFor(metric.id).type === 'percentage-change' ? '(%)' : `(${metric.unit})` }}
        <input
          type="number"
          :min="ruleFor(metric.id).type === 'missing-data' ? 1 : undefined"
          :step="ruleFor(metric.id).type === 'missing-data' ? 1 : 'any'"
          :value="thresholdValue(ruleFor(metric.id), 'warning')"
          :aria-label="`${metric.label} 预警阈值`"
          :data-testid="`threshold-warning-${metric.id}`"
          @input="setThreshold(metric.id, 'warning', $event)"
        />
      </label>
      <label v-if="ruleFor(metric.id).type === 'numeric'">
        上限 ({{ metric.unit }})
        <input
          type="number"
          step="any"
          :min="ruleFor(metric.id).lowerBound"
          :value="boundValue(ruleFor(metric.id), 'upperBound')"
          :aria-label="`${metric.label} 上限`"
          :data-testid="`threshold-upper-${metric.id}`"
          @input="setBound(metric.id, 'upperBound', $event)"
        />
      </label>
      <label v-else>
        严重 {{ ruleFor(metric.id).type === 'missing-data' ? '缺失次数' : ruleFor(metric.id).type === 'percentage-change' ? '(%)' : `(${metric.unit})` }}
        <input
          type="number"
          :min="ruleFor(metric.id).type === 'missing-data' ? 1 : undefined"
          :step="ruleFor(metric.id).type === 'missing-data' ? 1 : 'any'"
          :value="thresholdValue(ruleFor(metric.id), 'critical')"
          :aria-label="`${metric.label} 严重阈值`"
          :data-testid="`threshold-critical-${metric.id}`"
          @input="setThreshold(metric.id, 'critical', $event)"
        />
      </label>
      <div v-if="isLegacyNumericRule(metric.id)" class="legacy-thresholds">
        <span>已有数值规则，设置上下限后替换</span>
        <label>
          预警 ({{ metric.unit }})
          <input type="number" step="any" :value="thresholdValue(ruleFor(metric.id), 'warning')" :aria-label="`${metric.label} 预警阈值`" :data-testid="`threshold-warning-${metric.id}`" @input="setThreshold(metric.id, 'warning', $event)" />
        </label>
        <label>
          严重 ({{ metric.unit }})
          <input type="number" step="any" :value="thresholdValue(ruleFor(metric.id), 'critical')" :aria-label="`${metric.label} 严重阈值`" :data-testid="`threshold-critical-${metric.id}`" @input="setThreshold(metric.id, 'critical', $event)" />
        </label>
      </div>
    </div>
    <p v-if="boundError" class="threshold-bound-error" role="status">{{ boundError }}</p>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { KpiMetric } from '../../types/dashboard'
import type { MetricThresholdDirection, MetricThresholdRule, MetricThresholdType } from '../metric-alerts/thresholds'

const props = defineProps<{
  metrics: KpiMetric[]
  rules: MetricThresholdRule[]
}>()

const emit = defineEmits<{
  (event: 'update-rule', rule: MetricThresholdRule): void
  (event: 'delete-rule', metricId: string): void
}>()

const boundError = ref('')

function ruleFor(metricId: string): MetricThresholdRule {
  return props.rules.find(rule => rule.metricId === metricId) ?? {
    metricId, type: 'numeric', direction: 'above', warning: 0, critical: 0
  }
}

function isLegacyNumericRule(metricId: string): boolean {
  const rule = props.rules.find(item => item.metricId === metricId)
  return Boolean(rule && rule.type === 'numeric' && rule.lowerBound === undefined && rule.upperBound === undefined && (rule.warning !== undefined || rule.critical !== undefined))
}

function update(metricId: string, patch: Partial<MetricThresholdRule>): void {
  emit('update-rule', { ...ruleFor(metricId), ...patch })
}

function thresholdValue(rule: MetricThresholdRule, level: 'warning' | 'critical'): number {
  if (rule.type === 'missing-data') {
    return (level === 'warning' ? rule.warningAfterMissing : rule.criticalAfterMissing) ?? (level === 'warning' ? 1 : 3)
  }
  return (level === 'warning' ? rule.warning : rule.critical) ?? 0
}

function boundValue(rule: MetricThresholdRule, bound: 'lowerBound' | 'upperBound'): number | '' {
  return rule[bound] ?? ''
}

function setBound(metricId: string, bound: 'lowerBound' | 'upperBound', event: Event): void {
  const input = event.target as HTMLInputElement
  const value = input.value === '' ? undefined : Number(input.value)
  if (value !== undefined && !Number.isFinite(value)) return
  const rule = ruleFor(metricId)
  const otherBound = bound === 'lowerBound' ? rule.upperBound : rule.lowerBound
  const conflicts = value !== undefined && otherBound !== undefined &&
    (bound === 'lowerBound' ? value > otherBound : value < otherBound)
  if (conflicts) {
    input.value = String(rule[bound] ?? '')
    boundError.value = bound === 'lowerBound' ? '下限不能高于上限，请先调整或清空上限。' : '上限不能低于下限，请先调整或清空下限。'
    return
  }
  boundError.value = ''
  const nextRule: MetricThresholdRule = { ...rule, [bound]: value, warning: undefined, critical: undefined }
  if (nextRule.lowerBound === undefined && nextRule.upperBound === undefined) {
    emit('delete-rule', metricId)
    return
  }
  emit('update-rule', nextRule)
}

function setThreshold(metricId: string, level: 'warning' | 'critical', event: Event): void {
  const rule = ruleFor(metricId)
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  if (rule.type === 'missing-data') {
    update(metricId, level === 'warning' ? { warningAfterMissing: Math.max(1, Math.round(value)) } : { criticalAfterMissing: Math.max(1, Math.round(value)) })
  } else {
    update(metricId, level === 'warning' ? { warning: value } : { critical: value })
  }
}

function deleteRule(metricId: string): void {
  boundError.value = ''
  emit('delete-rule', metricId)
}
</script>

<style scoped>
.threshold-settings h3 { margin: 0 0 10px; font-size: 13px; }
.threshold-row { display: grid; grid-template-columns: 1.45fr 1.05fr .9fr .9fr .9fr; gap: 8px; align-items: end; padding: 8px 0; border-top: 1px solid var(--grid-line); }
.threshold-heading { display: flex; align-items: center; justify-content: space-between; gap: 8px; align-self: center; }
.threshold-heading strong { font-size: 11px; }
.threshold-delete { padding: 4px 6px; border: 1px solid var(--border-panel); border-radius: 5px; background: var(--bg-subtle); color: var(--text-secondary); font-size: 10px; cursor: pointer; }
.threshold-delete:hover { border-color: var(--accent-danger); color: var(--accent-danger); }
.legacy-thresholds { grid-column: 1 / -1; display: grid; grid-template-columns: 2.5fr 1fr 1fr; gap: 8px; align-items: end; color: var(--text-muted); font-size: 10px; }
.threshold-settings label { display: grid; gap: 4px; color: var(--text-muted); font-size: 10px; }
.threshold-bound-error { margin: 8px 0 0; color: var(--accent-danger); font-size: 11px; }
.threshold-settings input,.threshold-settings select { width: 100%; min-width: 0; border: 1px solid var(--border-panel); border-radius: 5px; background: var(--bg-subtle); color: var(--text-primary); padding: 6px; font-size: 11px; }
</style>
