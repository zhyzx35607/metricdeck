<template>
  <section class="metric-alert-center deck-panel" aria-label="Metric alerts and annotations">
    <div class="alert-overview" :data-state="overallStatus">
      <div>
        <span class="center-eyebrow">METRIC HEALTH</span>
        <strong class="overall-status" :class="`status-${overallStatus}`">{{ overallStatus.toUpperCase() }}</strong>
        <p class="summary-copy" data-testid="metric-alert-summary">
          <template v-if="activeCount">{{ activeCount }} metric{{ activeCount === 1 ? '' : 's' }} · {{ overallStatus.toUpperCase() }} · {{ topReason }}</template>
          <template v-else>All metrics healthy · No active threshold breaches</template>
        </p>
      </div>
      <p v-if="latestTransition" class="transition-copy" aria-live="polite" data-testid="metric-alert-transition">{{ latestTransition }}</p>
      <p v-else class="transition-copy">Threshold changes appear here with their time and cause.</p>
    </div>

    <div class="center-actions" data-snapshot-exclude>
      <details class="center-details threshold-details">
        <summary data-testid="threshold-config-toggle">Configure thresholds</summary>
        <div class="center-popover threshold-popover">
          <h3>Metric thresholds</h3>
          <div v-for="metric in metrics" :key="metric.id" class="threshold-row">
            <strong>{{ metric.label }}</strong>
            <label>
              Rule
              <select :value="ruleFor(metric.id).type" :aria-label="`${metric.label} threshold rule`" @change="update(metric.id, { type: ($event.target as HTMLSelectElement).value as MetricThresholdType })">
                <option value="numeric">Numeric value</option>
                <option value="percentage-change">Percentage change</option>
                <option value="missing-data">Missing data</option>
              </select>
            </label>
            <label v-if="ruleFor(metric.id).type !== 'missing-data'">
              Direction
              <select :value="ruleFor(metric.id).direction ?? 'above'" :aria-label="`${metric.label} threshold direction`" @change="update(metric.id, { direction: ($event.target as HTMLSelectElement).value as MetricThresholdDirection })">
                <option value="above">Above</option>
                <option value="below">Below</option>
              </select>
            </label>
            <label>
              Warning {{ ruleFor(metric.id).type === 'missing-data' ? 'after readings' : ruleFor(metric.id).type === 'percentage-change' ? '(%)' : `(${metric.unit})` }}
              <input
                type="number"
                :min="ruleFor(metric.id).type === 'missing-data' ? 1 : undefined"
                :step="ruleFor(metric.id).type === 'missing-data' ? 1 : 'any'"
                :value="thresholdValue(ruleFor(metric.id), 'warning')"
                :aria-label="`${metric.label} warning threshold`"
                :data-testid="`threshold-warning-${metric.id}`"
                @input="setThreshold(metric.id, 'warning', $event)"
              />
            </label>
            <label>
              Critical {{ ruleFor(metric.id).type === 'missing-data' ? 'after readings' : ruleFor(metric.id).type === 'percentage-change' ? '(%)' : `(${metric.unit})` }}
              <input
                type="number"
                :min="ruleFor(metric.id).type === 'missing-data' ? 1 : undefined"
                :step="ruleFor(metric.id).type === 'missing-data' ? 1 : 'any'"
                :value="thresholdValue(ruleFor(metric.id), 'critical')"
                :aria-label="`${metric.label} critical threshold`"
                :data-testid="`threshold-critical-${metric.id}`"
                @input="setThreshold(metric.id, 'critical', $event)"
              />
            </label>
          </div>
        </div>
      </details>

      <details class="center-details annotation-details">
        <summary>Add annotation</summary>
        <form class="center-popover annotation-popover" @submit.prevent="submitAnnotation">
          <h3>Annotate a business event</h3>
          <label>Timestamp <input v-model="annotationTime" type="datetime-local" required /></label>
          <label>Author <input v-model="annotationAuthor" maxlength="80" required /></label>
          <label>Event <input v-model="annotationText" maxlength="240" placeholder="Incident, launch, or business event" required /></label>
          <div class="annotation-options">
            <label>Metric <select v-model="annotationMetric"><option value="">Dashboard-wide</option><option v-for="metric in metrics" :key="metric.id" :value="metric.id">{{ metric.label }}</option></select></label>
            <label>Color <input v-model="annotationColor" type="color" /></label>
          </div>
          <button type="submit">Save annotation</button>
        </form>
      </details>
      <button class="center-button" type="button" data-testid="export-annotations-btn" @click="$emit('export-annotations')">Export annotations CSV</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { KpiMetric } from '../../types/dashboard'
import type { MetricAnnotation } from './annotations'
import type { MetricAlertStatus, MetricThresholdDirection, MetricThresholdRule, MetricThresholdType } from './thresholds'

const props = defineProps<{
  metrics: KpiMetric[]
  rules: MetricThresholdRule[]
  overallStatus: MetricAlertStatus
  activeCount: number
  topReason: string
  latestTransition: string
}>()

const emit = defineEmits<{
  (event: 'update-rule', rule: MetricThresholdRule): void
  (event: 'add-annotation', annotation: Omit<MetricAnnotation, 'id'>): void
  (event: 'export-annotations'): void
}>()

function ruleFor(metricId: string): MetricThresholdRule {
  return props.rules.find(rule => rule.metricId === metricId) ?? {
    metricId, type: 'numeric', direction: 'above', warning: 0, critical: 0
  }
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

function currentLocalTime(): string {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

const annotationTime = ref(currentLocalTime())
const annotationAuthor = ref('Dashboard owner')
const annotationText = ref('')
const annotationColor = ref('#22d3ee')
const annotationMetric = ref('')

function submitAnnotation(): void {
  emit('add-annotation', {
    timestamp: new Date(annotationTime.value).toISOString(),
    author: annotationAuthor.value.trim(),
    text: annotationText.value.trim(),
    color: annotationColor.value,
    ...(annotationMetric.value ? { metricId: annotationMetric.value } : {}),
    chartId: 'trend'
  })
  annotationText.value = ''
}
</script>

<style scoped>
.metric-alert-center { position: relative; z-index: 4; min-height: 78px; padding: 10px 16px; flex-direction: row; align-items: center; justify-content: space-between; gap: 20px; overflow: visible; }
.alert-overview { display: flex; align-items: center; gap: 24px; min-width: 0; }
.center-eyebrow { display: block; color: var(--text-muted); font: 700 9px ui-monospace, monospace; letter-spacing: .1em; }
.overall-status { display: inline-block; margin-top: 3px; font-size: 12px; letter-spacing: .06em; }
.status-healthy { color: var(--accent-success); }
.status-warning { color: var(--accent-warning); }
.status-critical { color: var(--accent-danger); }
.summary-copy,.transition-copy { margin: 3px 0 0; color: var(--text-secondary); font-size: 11px; white-space: nowrap; }
.summary-copy { max-width: 690px; overflow: hidden; text-overflow: ellipsis; }
.transition-copy { max-width: 620px; color: var(--text-muted); }
.center-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.center-button,.center-details summary,.center-popover button { border: 1px solid var(--border-panel); border-radius: 7px; background: var(--bg-subtle); color: var(--text-primary); padding: 7px 10px; font-size: 11px; font-weight: 700; cursor: pointer; }
.center-details { position: relative; }
.center-popover { position: absolute; top: calc(100% + 9px); z-index: 20; padding: 14px; border: 1px solid var(--border-strong); border-radius: 10px; background: var(--bg-panel-elevated); box-shadow: var(--shadow-panel); }
.threshold-popover { left: 0; width: 970px; max-height: 590px; overflow: auto; }
.annotation-popover { right: 0; width: 390px; display: grid; gap: 9px; }
.center-popover h3 { margin: 0 0 10px; font-size: 13px; }
.threshold-row { display: grid; grid-template-columns: 1.45fr 1.05fr .9fr .9fr .9fr; gap: 8px; align-items: end; padding: 8px 0; border-top: 1px solid var(--grid-line); }
.threshold-row > strong { align-self: center; font-size: 11px; }
.center-popover label { display: grid; gap: 4px; color: var(--text-muted); font-size: 10px; }
.center-popover input,.center-popover select { width: 100%; min-width: 0; border: 1px solid var(--border-panel); border-radius: 5px; background: var(--bg-subtle); color: var(--text-primary); padding: 6px; font-size: 11px; }
.center-popover input[type=color] { height: 30px; padding: 2px; }
.annotation-options { display: grid; grid-template-columns: 1fr 70px; gap: 9px; }
.center-popover button { justify-self: end; }
</style>
