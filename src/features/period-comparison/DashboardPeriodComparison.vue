<template>
  <section
    id="dashboard-period-comparison"
    class="dashboard-period-comparison"
    data-testid="dashboard-period-comparison"
    aria-labelledby="dashboard-period-comparison-title"
  >
    <header class="dashboard-period-comparison__heading">
      <div>
        <h2 id="dashboard-period-comparison-title">看板周期对比</h2>
        <p>按各指标的聚合方式比较本期与上期。</p>
      </div>
      <button
        type="button"
        class="dashboard-period-comparison__export"
        data-testid="dashboard-period-comparison-export-csv"
        :disabled="!metricComparisons.length"
        @click="downloadCsv"
      >
        下载 CSV
      </button>
    </header>

    <div class="dashboard-period-comparison__periods" role="group" aria-label="周期日期">
      <fieldset class="dashboard-period-comparison__period">
        <legend>本期</legend>
        <label>
          <span>开始日期</span>
          <input
            type="date"
            :value="currentRange.startDate"
            data-testid="dashboard-period-current-start"
            @input="updateCurrentDate('startDate', $event)"
          >
        </label>
        <label>
          <span>结束日期</span>
          <input
            type="date"
            :value="currentRange.endDate"
            data-testid="dashboard-period-current-end"
            @input="updateCurrentDate('endDate', $event)"
          >
        </label>
      </fieldset>

      <fieldset class="dashboard-period-comparison__period">
        <legend>上期</legend>
        <label>
          <span>开始日期</span>
          <input
            type="date"
            :value="previousRange?.startDate ?? ''"
            data-testid="dashboard-period-previous-start"
            @input="updatePreviousDate('startDate', $event)"
          >
        </label>
        <label>
          <span>结束日期</span>
          <input
            type="date"
            :value="previousRange?.endDate ?? ''"
            data-testid="dashboard-period-previous-end"
            @input="updatePreviousDate('endDate', $event)"
          >
        </label>
        <button
          type="button"
          class="dashboard-period-comparison__reset"
          data-testid="dashboard-period-previous-reset"
          :disabled="!previousRangeOverrides.has(dashboardId)"
          @click="resetPreviousRange"
        >
          恢复自动上期
        </button>
      </fieldset>
    </div>

    <p v-if="!metrics.length" class="dashboard-period-comparison__empty" role="status">
      当前看板没有可比较的指标。
    </p>
    <div v-else class="dashboard-period-comparison__metrics">
      <article
        v-for="item in metricComparisons"
        :key="item.metric.id"
        class="dashboard-period-comparison__metric"
        :data-testid="`dashboard-period-comparison-metric-${item.metric.id}`"
      >
        <header class="dashboard-period-comparison__metric-heading">
          <div>
            <h3>{{ item.metric.label }}</h3>
            <p>{{ item.description }}</p>
          </div>
        </header>

        <dl class="dashboard-period-comparison__values">
          <div>
            <dt>本期数值</dt>
            <dd data-testid="current-value">{{ item.currentValue }}</dd>
          </div>
          <div>
            <dt>上期数值</dt>
            <dd data-testid="previous-value">{{ item.previousValue }}</dd>
          </div>
          <div>
            <dt>差额</dt>
            <dd data-testid="difference">{{ item.difference }}</dd>
          </div>
          <div>
            <dt>变化比例</dt>
            <dd data-testid="percent-change">{{ item.percentChange }}</dd>
          </div>
        </dl>

        <div class="dashboard-period-comparison__details">
          <p
            data-testid="comparison-status"
            role="status"
            :class="{ 'is-unavailable': item.comparison.unavailableReason }"
          >
            {{ item.status }}
          </p>
          <p v-if="item.currentCoverageText" class="dashboard-period-comparison__coverage">
            {{ item.currentCoverageText }}
          </p>
          <p v-if="item.previousCoverageText" class="dashboard-period-comparison__coverage">
            {{ item.previousCoverageText }}
          </p>
          <p
            v-if="item.baselineNote"
            class="dashboard-period-comparison__baseline"
          >
            {{ item.baselineNote }}
          </p>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import type { KpiMetric } from '../../types/dashboard'
import {
  compareMetricPeriods,
  type MetricPeriodCoverage,
  type MetricPeriodRange
} from './metric-comparison'
import {
  buildDashboardAnalysisSnapshotHtml,
  buildPeriodComparisonCsv,
  type DashboardAnalysisSnapshotData
} from './export'
import {
  formatMetricPeriodDifference,
  formatMetricPeriodPercent,
  formatMetricPeriodValue
} from './format'

const props = defineProps<{
  dashboardId: string
  dashboardTitle?: string
  filters?: DashboardAnalysisSnapshotData['filters']
  snapshotVisible?: boolean
  metrics: KpiMetric[]
  currentRange: MetricPeriodRange
}>()

const emit = defineEmits<{
  'update:currentRange': [range: MetricPeriodRange]
}>()

const previousRangeOverrides = reactive(new Map<string, MetricPeriodRange>())

const previousRange = computed(() =>
  previousRangeOverrides.get(props.dashboardId) ?? automaticPreviousRange(props.currentRange)
)

const metricComparisons = computed(() => props.metrics.map(metric => {
  const hasDatedObservations = metric.observations?.some(observation => parseCalendarDate(observation.date) !== null) ?? false
  const comparison = compareMetricPeriods(
    metric.observations ?? [],
    metric.aggregation,
    metric.cumulative,
    props.currentRange.startDate,
    props.currentRange.endDate,
    previousRange.value ?? undefined
  )
  return {
    metric,
    comparison,
    description: `${aggregationLabel(metric)} · ${metric.unit || '无单位'}${metric.cumulative ? ' · 累计指标' : ''}`,
    currentValue: formatMetricPeriodValue(comparison.currentValue, metric),
    previousValue: formatMetricPeriodValue(comparison.previousValue, metric),
    difference: formatMetricPeriodDifference(comparison.difference, metric),
    percentChange: formatMetricPeriodPercent(comparison.percentChange),
    status: `${comparison.unavailableReason ?? '两期均有可计算的指标值。'}${hasDatedObservations ? '' : '该指标暂无有效日期观测，无法按周期比较。'}`,
    currentCoverageText: coverageLabel('本期', comparison.currentCoverage),
    previousCoverageText: coverageLabel('上期', comparison.previousCoverage),
    baselineNote: metric.cumulative && (comparison.currentBaselineAssumedZero || comparison.previousBaselineAssumedZero)
      ? '区间开始前暂无有效快照，累计指标基线按 0 计算。'
      : ''
  }
}))

watch(
  () => [props.dashboardId, props.currentRange.startDate, props.currentRange.endDate] as const,
  ([dashboardId, startDate, endDate], [previousDashboardId, previousStartDate, previousEndDate]) => {
    if (dashboardId !== previousDashboardId) return
    if (startDate === previousStartDate && endDate === previousEndDate) return
    previousRangeOverrides.delete(dashboardId)
  }
)

function updateCurrentDate(field: keyof MetricPeriodRange, event: Event): void {
  const input = event.currentTarget as HTMLInputElement
  emit('update:currentRange', { ...props.currentRange, [field]: input.value })
}

function updatePreviousDate(field: keyof MetricPeriodRange, event: Event): void {
  const input = event.currentTarget as HTMLInputElement
  const currentPreviousRange = previousRange.value
  const updatedRange = {
    startDate: currentPreviousRange?.startDate ?? '',
    endDate: currentPreviousRange?.endDate ?? ''
  }
  updatedRange[field] = input.value
  previousRangeOverrides.set(props.dashboardId, updatedRange)
}

function resetPreviousRange(): void {
  previousRangeOverrides.delete(props.dashboardId)
}

function downloadCsv(): void {
  if (!metricComparisons.value.length) return

  const csv = buildPeriodComparisonCsv(metricComparisons.value.map(item => {
    const { currentValue, previousValue, difference, percentChange } = item.comparison
    const changeStatus = currentValue === null && previousValue === null
      ? 'no-data'
      : currentValue === null || previousValue === null
        ? 'not-comparable'
        : 'comparable'
    const changePercentStatus = changeStatus === 'no-data'
      ? 'no-data'
      : difference === null || percentChange === null
        ? 'not-comparable'
        : 'comparable'

    return {
      metricLabel: item.metric.label,
      currentRange: rangeLabel(props.currentRange),
      previousRange: rangeLabel(previousRange.value),
      currentTotal: currentValue,
      previousTotal: previousValue,
      change: difference,
      changePercent: percentChange,
      changeStatus,
      changePercentStatus
    }
  }))
  const blobUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = `metricdeck-${safeFilename(props.dashboardId)}-周期比较.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
}

function downloadAnalysisSnapshot(): void {
  if (props.snapshotVisible === false || !metricComparisons.value.length) return

  const title = props.dashboardTitle ?? props.dashboardId
  const html = buildDashboardAnalysisSnapshotHtml({
    dashboardTitle: title,
    generatedAt: new Date().toISOString(),
    filters: props.filters?.map(({ label, value }) => ({ label, value })) ?? [],
    currentRange: rangeLabel(props.currentRange),
    previousRange: rangeLabel(previousRange.value),
    metrics: metricComparisons.value.map(item => ({
      label: item.metric.label,
      description: item.description,
      currentValue: item.currentValue,
      previousValue: item.previousValue,
      difference: item.difference,
      percentChange: item.percentChange,
      notes: [item.status, item.currentCoverageText, item.previousCoverageText, item.baselineNote].filter(Boolean)
    }))
  })
  const blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = `metricdeck-${safeFilename(title)}-分析快照.html`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
}

defineExpose({ downloadAnalysisSnapshot })

function rangeLabel(range: MetricPeriodRange | null): string {
  return range ? `${range.startDate || '未设置'} 至 ${range.endDate || '未设置'}` : '未设置'
}

function coverageLabel(period: string, coverage: MetricPeriodCoverage | null): string {
  return coverage
    ? `${period}已记录 ${coverage.recordedDays} / ${coverage.calendarDays} 天， 有效值 ${coverage.validValues} 条， 缺失值 ${coverage.missingValues} 条。`
    : ''
}

function safeFilename(value: string): string {
  return value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim() || 'dashboard'
}

function aggregationLabel(metric: KpiMetric): string {
  if (metric.aggregation === 'sum') return '求和'
  if (metric.aggregation === 'count') return '计数'
  if (metric.aggregation === 'average') return '均值'
  return '最新观测值'
}

function automaticPreviousRange(currentRange: MetricPeriodRange): MetricPeriodRange | null {
  const startMilliseconds = parseCalendarDate(currentRange.startDate)
  const endMilliseconds = parseCalendarDate(currentRange.endDate)
  if (startMilliseconds === null || endMilliseconds === null || startMilliseconds > endMilliseconds) return null

  const start = new Date(startMilliseconds)
  const end = new Date(endMilliseconds)
  const isFullCalendarMonth = start.getUTCDate() === 1
    && start.getUTCFullYear() === end.getUTCFullYear()
    && start.getUTCMonth() === end.getUTCMonth()
    && end.getUTCDate() === new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate()

  if (isFullCalendarMonth) {
    const previousStart = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 1, 1))
    const previousEnd = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), 0))
    return {
      startDate: previousStart.toISOString().slice(0, 10),
      endDate: previousEnd.toISOString().slice(0, 10)
    }
  }

  return compareMetricPeriods([], undefined, false, currentRange.startDate, currentRange.endDate).previousRange
}

function parseCalendarDate(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const milliseconds = Date.parse(`${value}T00:00:00Z`)
  if (!Number.isFinite(milliseconds) || new Date(milliseconds).toISOString().slice(0, 10) !== value) return null
  return milliseconds
}
</script>

<style scoped>
.dashboard-period-comparison {
  grid-column: 1 / -1;
  min-width: 0;
  padding: 1.1rem;
  color: var(--text-primary);
  background: var(--bg-panel);
  border: 1px solid var(--border-panel);
  border-radius: 14px;
  box-shadow: var(--shadow-panel);
}

.dashboard-period-comparison__heading,
.dashboard-period-comparison__metric-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.dashboard-period-comparison__heading h2,
.dashboard-period-comparison__metric-heading h3 {
  margin: 0;
  color: var(--text-primary);
}

.dashboard-period-comparison__heading p,
.dashboard-period-comparison__metric-heading p {
  margin: 0.35rem 0 0;
  color: var(--text-muted);
  font-size: 0.88rem;
}

.dashboard-period-comparison__periods {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
  margin: 1rem 0;
}

.dashboard-period-comparison__period {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: end;
  gap: 0.75rem;
  min-width: 0;
  margin: 0;
  padding: 0.8rem;
  border: 1px solid var(--border-panel);
  border-radius: 10px;
}

.dashboard-period-comparison__period legend {
  padding: 0 0.35rem;
  color: var(--text-secondary);
  font-weight: 700;
}

.dashboard-period-comparison__period label {
  display: grid;
  gap: 0.35rem;
  min-width: 0;
  color: var(--text-muted);
  font-size: 0.8rem;
}

.dashboard-period-comparison__period input {
  width: 100%;
  min-width: 0;
  padding: 0.52rem 0.6rem;
  color: var(--text-primary);
  color-scheme: light dark;
  background: var(--bg-subtle);
  border: 1px solid var(--border-panel);
  border-radius: 7px;
}

.dashboard-period-comparison__reset {
  justify-self: start;
  padding: 0.5rem 0.7rem;
  color: var(--text-secondary);
  background: var(--bg-subtle);
  border: 1px solid var(--border-panel);
  border-radius: 7px;
  cursor: pointer;
}

.dashboard-period-comparison__reset:disabled {
  opacity: 0.55;
  cursor: default;
}

.dashboard-period-comparison__metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 390px), 1fr));
  gap: 0.85rem;
}

.dashboard-period-comparison__metric {
  min-width: 0;
  padding: 0.9rem;
  background: var(--bg-panel-elevated);
  border: 1px solid var(--border-panel);
  border-radius: 10px;
}

.dashboard-period-comparison__values {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.7rem;
  margin: 0.85rem 0;
}

.dashboard-period-comparison__values > div {
  min-width: 0;
  padding: 0.7rem;
  background: var(--bg-subtle);
  border-radius: 8px;
}

.dashboard-period-comparison__values dt {
  color: var(--text-muted);
  font-size: 0.78rem;
}

.dashboard-period-comparison__values dd {
  overflow-wrap: anywhere;
  margin: 0.25rem 0 0;
  color: var(--text-primary);
  font-size: 1.05rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.dashboard-period-comparison__details p {
  margin: 0.35rem 0 0;
  color: var(--text-secondary);
  font-size: 0.8rem;
  line-height: 1.5;
}

.dashboard-period-comparison__details [role='status'].is-unavailable {
  color: var(--accent-warning);
}

.dashboard-period-comparison__empty {
  color: var(--text-muted);
}

@media (max-width: 760px) {
  .dashboard-period-comparison__periods {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 480px) {
  .dashboard-period-comparison {
    padding: 0.75rem;
  }

  .dashboard-period-comparison__period {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
