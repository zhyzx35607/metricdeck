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
          :aria-label="`${alert.label}${alert.observationDate ? `，最近记录日期 ${alert.observationDate}` : ''}，当前值 ${displayValue(alert.value, alert.unit)}，${alert.reason}，查看趋势`"
          :title="alert.reason"
          @click="$emit('focus-alert', alert.metricId)"
        >
          <strong>{{ alert.label }}</strong>
          <time v-if="alert.observationDate" class="active-alert-date" :data-testid="`metric-alert-date-${alert.metricId}`" :datetime="alert.observationDate">{{ alert.observationDate }}</time>
          <span v-if="alert.observationValue !== undefined" class="active-alert-value" :data-testid="`metric-alert-observation-value-${alert.metricId}`">记录值 {{ displayValue(alert.observationValue, alert.unit) }}</span>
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
          <ThresholdSettings
            :metrics="metrics"
            :rules="rules"
            @update-rule="emit('update-rule', $event)"
            @delete-rule="emit('delete-rule', $event)"
          />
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
import type { MetricAlertStatus, MetricThresholdRule } from './thresholds'
import ThresholdSettings from '../metric-threshold-alerts/ThresholdSettings.vue'

defineProps<{
  metrics: KpiMetric[]
  rules: MetricThresholdRule[]
  alerts: Array<{ metricId: string; label: string; status: MetricAlertStatus; reason: string; value: number | null; unit: string; observationDate?: string; observationValue?: number }>
  overallStatus: MetricAlertStatus
  activeCount: number
  topReason: string
  latestTransition: string
}>()

const emit = defineEmits<{
  (event: 'update-rule', rule: MetricThresholdRule): void
  (event: 'delete-rule', metricId: string): void
  (event: 'focus-alert', metricId: string): void
  (event: 'add-annotation', annotation: Omit<MetricAnnotation, 'id'>): void
  (event: 'export-annotations'): void
}>()

function displayValue(value: number | null, unit: string): string {
  if (value === null) return '暂无数值'
  const formatted = value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
  return unit === '%' ? `${formatted}${unit}` : `${formatted}${unit ? ` ${unit}` : ''}`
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
.active-alert-date { color: var(--text-muted); font-size: 9px; text-align: right; white-space: nowrap; }
.active-alert-value,.active-alert-reason { color: var(--text-secondary); font-size: 9px; }
.active-alert-reason { grid-column: 1 / -1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.active-alert-link { color: var(--accent-primary); font-size: 9px; text-align: right; white-space: nowrap; }
.center-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
.center-button,.center-details summary,.center-popover button { border: 1px solid var(--border-panel); border-radius: 7px; background: var(--bg-subtle); color: var(--text-primary); padding: 7px 10px; font-size: 11px; font-weight: 700; cursor: pointer; }
.center-details { position: relative; }
.center-popover { position: absolute; top: calc(100% + 9px); z-index: 20; padding: 14px; border: 1px solid var(--border-strong); border-radius: 10px; background: var(--bg-panel-elevated); box-shadow: var(--shadow-panel); }
.threshold-popover { right: 0; width: 970px; max-height: 590px; overflow: auto; }
.annotation-popover { right: 0; width: 390px; display: grid; gap: 9px; }
.center-popover h3 { margin: 0 0 10px; font-size: 13px; }
.center-popover label { display: grid; gap: 4px; color: var(--text-muted); font-size: 10px; }
.center-popover input,.center-popover select { width: 100%; min-width: 0; border: 1px solid var(--border-panel); border-radius: 5px; background: var(--bg-subtle); color: var(--text-primary); padding: 6px; font-size: 11px; }
.center-popover input[type=color] { height: 30px; padding: 2px; }
.annotation-options { display: grid; grid-template-columns: 1fr 70px; gap: 9px; }
.center-popover button { justify-self: end; }
</style>
