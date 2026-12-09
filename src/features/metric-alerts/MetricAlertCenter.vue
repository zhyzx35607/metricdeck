<template>
  <section class="metric-alert-center deck-panel" aria-label="指标告警与注释">
    <div class="alert-overview" :data-state="overallStatus">
      <div>
        <span class="center-eyebrow">指标状态</span>
        <strong class="overall-status" :class="`status-${overallStatus}`">{{ statusLabel(overallStatus) }}</strong>
        <p class="summary-copy" data-testid="metric-alert-summary">
          <template v-if="activeCount">{{ activeCount }} 项指标 · {{ statusLabel(overallStatus) }} · {{ topReason }}</template>
          <template v-else>所有指标状态正常 · 当前无阈值告警</template>
        </p>
      </div>
      <p v-if="latestTransition" class="transition-copy" aria-live="polite" data-testid="metric-alert-transition">{{ latestTransition }}</p>
      <p v-else class="transition-copy">阈值变更的时间和原因会显示在这里。</p>
      <div v-if="alerts.length" class="active-alert-list" aria-label="当前异常指标" data-testid="metric-alert-list">
        <button
          v-for="alert in alerts"
          :key="alert.metricId"
          type="button"
          class="active-alert-item"
          :data-testid="`metric-alert-item-${alert.metricId}`"
          :aria-label="`${alert.label}当前值 ${displayValue(alert.value, alert.unit)}，${alert.reason}，查看趋势`"
          :title="alert.reason"
          @click="$emit('focus-alert', alert.metricId)"
        >
          <strong>{{ alert.label }}</strong>
          <span class="active-alert-value">当前 {{ displayValue(alert.value, alert.unit) }}</span>
          <span class="active-alert-reason">{{ alert.reason }}</span>
          <span class="active-alert-link">查看趋势 →</span>
        </button>
      </div>
    </div>

    <div class="center-actions" data-snapshot-exclude>
      <details class="center-details threshold-details">
        <summary data-testid="threshold-config-toggle">配置阈值</summary>
        <div class="center-popover threshold-popover">
          <h3>指标阈值</h3>
          <div v-for="metric in metrics" :key="metric.id" class="threshold-row">
            <strong>{{ metric.label }}</strong>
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
        </div>
      </details>

      <details class="center-details annotation-details">
        <summary>添加注释</summary>
        <form class="center-popover annotation-popover" @submit.prevent="submitAnnotation">
          <h3>记录业务事件</h3>
          <label>时间 <input v-model="annotationTime" type="datetime-local" required /></label>
          <label>记录人 <input v-model="annotationAuthor" maxlength="80" required /></label>
          <label>事件 <input v-model="annotationText" maxlength="240" placeholder="例如故障、发布或业务事件" required /></label>
          <div class="annotation-options">
            <label>指标 <select v-model="annotationMetric"><option value="">整个仪表盘</option><option v-for="metric in metrics" :key="metric.id" :value="metric.id">{{ metric.label }}</option></select></label>
            <label>颜色 <input v-model="annotationColor" type="color" /></label>
          </div>
          <button type="submit">保存注释</button>
        </form>
      </details>
      <button class="center-button" type="button" data-testid="export-annotations-btn" @click="$emit('export-annotations')">导出注释 CSV</button>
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
  alerts: Array<{ metricId: string; label: string; status: MetricAlertStatus; reason: string; value: number | null; unit: string }>
  overallStatus: MetricAlertStatus
  activeCount: number
  topReason: string
  latestTransition: string
}>()

const emit = defineEmits<{
  (event: 'update-rule', rule: MetricThresholdRule): void
  (event: 'focus-alert', metricId: string): void
  (event: 'add-annotation', annotation: Omit<MetricAnnotation, 'id'>): void
  (event: 'export-annotations'): void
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

function displayValue(value: number | null, unit: string): string {
  if (value === null) return '暂无数值'
  const formatted = value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
  return unit === '%' ? `${formatted}${unit}` : `${formatted}${unit ? ` ${unit}` : ''}`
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
  update(metricId, { [bound]: value, warning: undefined, critical: undefined })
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
const annotationAuthor = ref('仪表盘负责人')
const annotationText = ref('')
const annotationColor = ref('#22d3ee')
const annotationMetric = ref('')

function statusLabel(status: MetricAlertStatus): string {
  return status === 'healthy' ? '正常' : status === 'warning' ? '预警' : '严重'
}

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
.alert-overview { display: flex; align-items: center; gap: 20px; min-width: 0; flex: 1; }
.center-eyebrow { display: block; color: var(--text-muted); font: 700 9px ui-monospace, monospace; letter-spacing: .1em; }
.overall-status { display: inline-block; margin-top: 3px; font-size: 12px; letter-spacing: .06em; }
.status-healthy { color: var(--accent-success); }
.status-warning { color: var(--accent-warning); }
.status-critical { color: var(--accent-danger); }
.summary-copy,.transition-copy { margin: 3px 0 0; color: var(--text-secondary); font-size: 11px; white-space: nowrap; }
.summary-copy { max-width: 690px; overflow: hidden; text-overflow: ellipsis; }
.transition-copy { max-width: 620px; color: var(--text-muted); }
.active-alert-list { display: flex; align-items: stretch; gap: 6px; min-width: 0; max-width: 58%; max-height: 58px; overflow: auto; }
.active-alert-item { display: grid; grid-template-columns: auto auto; align-content: center; align-items: center; gap: 2px 8px; min-width: 190px; max-width: 280px; padding: 5px 8px; border: 1px solid color-mix(in srgb, var(--accent-warning) 45%, var(--border-panel)); border-radius: 7px; background: var(--bg-subtle); color: var(--text-primary); text-align: left; cursor: pointer; }
.active-alert-item strong { overflow: hidden; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.active-alert-value,.active-alert-reason { color: var(--text-secondary); font-size: 9px; }
.active-alert-reason { grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.active-alert-link { color: var(--accent-primary); font-size: 9px; text-align: right; white-space: nowrap; }
.center-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.center-button,.center-details summary,.center-popover button { border: 1px solid var(--border-panel); border-radius: 7px; background: var(--bg-subtle); color: var(--text-primary); padding: 7px 10px; font-size: 11px; font-weight: 700; cursor: pointer; }
.center-details { position: relative; }
.center-popover { position: absolute; top: calc(100% + 9px); z-index: 20; padding: 14px; border: 1px solid var(--border-strong); border-radius: 10px; background: var(--bg-panel-elevated); box-shadow: var(--shadow-panel); }
.threshold-popover { left: 0; width: 970px; max-height: 590px; overflow: auto; }
.annotation-popover { right: 0; width: 390px; display: grid; gap: 9px; }
.center-popover h3 { margin: 0 0 10px; font-size: 13px; }
.threshold-row { display: grid; grid-template-columns: 1.45fr 1.05fr .9fr .9fr .9fr; gap: 8px; align-items: end; padding: 8px 0; border-top: 1px solid var(--grid-line); }
.threshold-row > strong { align-self: center; font-size: 11px; }
.legacy-thresholds { grid-column: 1 / -1; display: grid; grid-template-columns: 2.5fr 1fr 1fr; gap: 8px; align-items: end; color: var(--text-muted); font-size: 10px; }
.center-popover label { display: grid; gap: 4px; color: var(--text-muted); font-size: 10px; }
.threshold-bound-error { margin: 8px 0 0; color: var(--accent-danger); font-size: 11px; }
.center-popover input,.center-popover select { width: 100%; min-width: 0; border: 1px solid var(--border-panel); border-radius: 5px; background: var(--bg-subtle); color: var(--text-primary); padding: 6px; font-size: 11px; }
.center-popover input[type=color] { height: 30px; padding: 2px; }
.annotation-options { display: grid; grid-template-columns: 1fr 70px; gap: 9px; }
.center-popover button { justify-self: end; }
</style>
