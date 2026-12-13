<template>
  <section class="period-comparison" data-testid="period-comparison" aria-labelledby="period-comparison-title">
    <header class="panel-heading">
      <div>
        <p class="eyebrow">MetricDeck · 周期比较</p>
        <h2 id="period-comparison-title">并排比较经营周期</h2>
        <p class="description">沿用指标卡的聚合方式，查看两期总值、差额和地区或渠道变化。</p>
      </div>
      <button type="button" class="close-button" data-testid="period-comparison-close" @click="emit('close')">返回指标卡</button>
    </header>

    <div class="controls" aria-label="周期比较设置">
      <label>
        日期字段
        <select v-model="dateColumn" data-testid="period-date-column">
          <option v-for="column in availableDateColumns" :key="column" :value="column">{{ column }}</option>
        </select>
      </label>
      <label>
        指标字段
        <select v-model="measureColumn" data-testid="period-measure-column">
          <option v-for="column in numericMeasureColumns" :key="column" :value="column">{{ column }}</option>
        </select>
      </label>
      <div class="aggregation-label" data-testid="period-aggregation">指标算法：{{ aggregationLabel }}</div>
      <label v-if="dimensionColumns.length">
        分组维度
        <select v-model="dimension" data-testid="period-dimension">
          <option v-for="column in dimensionColumns" :key="column" :value="column">{{ column }}</option>
        </select>
      </label>

      <fieldset class="period-fields">
        <legend>本期 · {{ rangeDays(currentStart, currentEnd) }} 天</legend>
        <label>开始日期<input v-model="currentStart" type="date" data-testid="period-current-start" /></label>
        <label>结束日期<input v-model="currentEnd" type="date" data-testid="period-current-end" /></label>
      </fieldset>
      <fieldset class="period-fields">
        <legend>对照期 · {{ rangeDays(previousStart, previousEnd) }} 天</legend>
        <label>开始日期<input v-model="previousStart" type="date" data-testid="period-previous-start" /></label>
        <label>结束日期<input v-model="previousEnd" type="date" data-testid="period-previous-end" /></label>
        <button type="button" class="secondary-button" data-testid="period-previous-equal-length" @click="usePreviousEqualPeriod">
          上一等长周期
        </button>
      </fieldset>
    </div>

    <p v-if="!availableDateColumns.length" class="notice" role="status">没有识别到日期字段，请检查导入的数据。</p>
    <p v-else-if="!numericMeasureColumns.length" class="notice" role="status">没有可用的数值指标；求和、计数和均值均需选择一个数值字段。</p>
    <p v-else-if="!validRanges" class="notice" role="status">请为两期分别选择有效的开始和结束日期。</p>
    <template v-else-if="analysis">
      <section class="summary" aria-label="两期指标比较">
        <div class="summary-stat">
          <span>本期{{ aggregation === 'average' ? '均值' : '总值' }}</span>
          <strong data-testid="period-current-total">{{ formatValue(analysis.currentTotal) }}</strong>
          <small>{{ rangeLabel(currentStart, currentEnd) }}</small>
        </div>
        <div class="summary-stat">
          <span>对照期{{ aggregation === 'average' ? '均值' : '总值' }}</span>
          <strong data-testid="period-previous-total">{{ formatValue(analysis.previousTotal) }}</strong>
          <small>{{ rangeLabel(previousStart, previousEnd) }}</small>
        </div>
        <div class="summary-stat total-change">
          <span>绝对变化</span>
          <strong data-testid="period-change" :class="changeClass(analysis.change)">{{ formatSigned(analysis.change, analysis.changeStatus) }}</strong>
        </div>
        <div class="summary-stat total-change">
          <span>变化百分比</span>
          <strong data-testid="period-change-percent" :class="changeClass(analysis.change)">{{ formatPercent(analysis.changePercent, analysis.changePercentStatus, analysis.previousTotal) }}</strong>
        </div>
      </section>

      <p v-if="analysis.changeStatus === 'no-data'" class="notice" data-testid="period-no-data" role="status">
        本期和对照期均没有可计算的指标值，差额和变化百分比均无数据。
      </p>
      <p v-else-if="analysis.changeStatus === 'not-comparable' && analysis.currentTotal === null" class="notice" data-testid="period-current-no-data" role="status">
        本期没有可计算的指标值，无法比较两期变化。
      </p>
      <p v-else-if="analysis.changeStatus === 'not-comparable'" class="notice" data-testid="period-previous-no-data" role="status">
        对照期没有可计算的指标值，无法比较两期变化。
      </p>
      <p v-else-if="analysis.changePercentStatus === 'not-comparable'" class="notice" data-testid="period-zero-baseline" role="status">
        对照期总值为 0，变化百分比不适用。
      </p>

      <section v-if="dimension" class="chart-panel" aria-label="本期和对照期并排柱状图">
        <div class="section-heading">
          <div><p class="eyebrow">分组差额排行</p><h3>{{ dimension }} · {{ measureColumn }}</h3></div>
          <span class="chart-legend"><i class="legend-current" /> 本期 <i class="legend-previous" /> 对照期</span>
        </div>
        <svg
          v-if="analysis.groups.length"
          class="comparison-chart"
          data-testid="period-comparison-chart"
          :viewBox="`0 0 760 ${chartHeight}`"
          role="img"
          :aria-label="`${dimension}各组本期和对照期并排比较图`"
        >
          <line class="chart-axis" :x1="zeroX" y1="12" :x2="zeroX" :y2="chartHeight - 12" />
          <g v-for="(item, index) in analysis.groups" :key="item.value">
            <text class="group-label" x="12" :y="35 + index * 44">{{ item.value }}</text>
            <rect class="bar-current" :x="barX(item.currentValue)" :y="18 + index * 44" :width="barWidth(item.currentValue)" height="12" rx="3">
              <title>{{ item.value }} · 本期 {{ formatValue(item.currentValue) }}</title>
            </rect>
            <rect class="bar-previous" :x="barX(item.previousValue)" :y="33 + index * 44" :width="barWidth(item.previousValue)" height="12" rx="3">
              <title>{{ item.value }} · 对照期 {{ formatValue(item.previousValue) }}</title>
            </rect>
            <text class="group-change" x="744" :y="34 + index * 44" text-anchor="end">{{ formatSigned(item.change, item.changeStatus) }}</text>
          </g>
        </svg>
        <p v-else class="empty-state">所选区间内没有可比较的分组数据。</p>
      </section>

      <section v-if="dimension" class="table-panel" aria-label="分组周期比较明细">
        <div class="section-heading">
          <div><p class="eyebrow">分组明细</p><h3>{{ analysis.groups.length }} 个分组 · 按绝对差额排序</h3></div>
          <button type="button" class="primary-button" data-testid="period-export-html" :disabled="!analysis.groups.length" @click="downloadHtml">
            导出离线 HTML
          </button>
        </div>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ dimension }}</th>
                <th scope="col">本期</th>
                <th scope="col">对照期</th>
                <th scope="col">绝对变化</th>
                <th scope="col">变化百分比</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in analysis.groups" :key="item.value" :data-testid="`period-group-${item.value}`">
                <th scope="row">{{ item.value }}</th>
                <td>{{ formatValue(item.currentValue) }}</td>
                <td>{{ formatValue(item.previousValue) }}</td>
                <td :class="changeClass(item.change)">{{ formatSigned(item.change, item.changeStatus) }}</td>
                <td :class="changeClass(item.change)">{{ formatPercent(item.changePercent, item.changePercentStatus, item.previousValue) }}</td>
              </tr>
              <tr class="total-row">
                <th scope="row">{{ aggregation === 'average' ? '整体均值' : '合计' }}</th>
                <td>{{ formatValue(analysis.currentTotal) }}</td>
                <td>{{ formatValue(analysis.previousTotal) }}</td>
                <td :class="changeClass(analysis.change)">{{ formatSigned(analysis.change, analysis.changeStatus) }}</td>
                <td :class="changeClass(analysis.change)">{{ formatPercent(analysis.changePercent, analysis.changePercentStatus, analysis.previousTotal) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="helper-note">仅出现在一期的分组仍会列出；缺失的一期按 0 参与差额计算。空白维度显示为“（空白）”。</p>
      </section>
      <p v-else class="empty-state">数据中没有可用的分组字段；可以查看上方总值比较。</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { dateColumns, dateValue, numericColumns, type Aggregation, type CsvRecord, type CsvTable } from '../csv-scorecards/data'
import { comparePeriods, type PeriodComparisonStatus } from './calculations'
import { buildPeriodComparisonHtml } from './export'

const props = withDefaults(defineProps<{
  table: CsvTable
  sourceName: string
  initialDateColumn?: string
  initialMeasureColumn?: string
  aggregation: Aggregation
  defaultPeriod: number
}>(), {
  initialDateColumn: '',
  initialMeasureColumn: '',
  defaultPeriod: 30
})
const emit = defineEmits<{ close: [] }>()

const availableDateColumns = computed(() => dateColumns(props.table))
const numericMeasureColumns = computed(() => numericColumns(props.table).filter(column => column !== dateColumn.value))
const dateColumn = ref(availableDateColumns.value.includes(props.initialDateColumn) ? props.initialDateColumn : availableDateColumns.value[0] ?? '')
const measureColumn = ref(numericColumns(props.table).includes(props.initialMeasureColumn) ? props.initialMeasureColumn : numericColumns(props.table)[0] ?? '')
const dimensionColumns = computed(() => props.table.headers.filter(column =>
  column !== dateColumn.value && column !== measureColumn.value && !availableDateColumns.value.includes(column)
))
const dimension = ref(dimensionColumns.value[0] ?? '')
const currentStart = ref('')
const currentEnd = ref('')
const previousStart = ref('')
const previousEnd = ref('')
const aggregationLabel = computed(() => props.aggregation === 'sum' ? '求和' : props.aggregation === 'count' ? '计数' : '均值')

watch(dimensionColumns, columns => {
  if (!columns.includes(dimension.value)) dimension.value = columns[0] ?? ''
}, { immediate: true })
watch([dateColumn, numericMeasureColumns], columns => {
  if (!columns[1].includes(measureColumn.value)) measureColumn.value = columns[1][0] ?? ''
}, { immediate: true })

watch([dateColumn, () => props.defaultPeriod], setDefaultRanges, { immediate: true })

const selectedRanges = computed(() => {
  const currentFrom = dateValue(currentStart.value)
  const currentTo = dateValue(currentEnd.value)
  const previousFrom = dateValue(previousStart.value)
  const previousTo = dateValue(previousEnd.value)
  if (currentFrom === null || currentTo === null || previousFrom === null || previousTo === null) return null
  if (currentFrom > currentTo || previousFrom > previousTo) return null
  return {
    current: [currentFrom, currentTo] as [number, number],
    previous: [previousFrom, previousTo] as [number, number]
  }
})
const validRanges = computed(() => selectedRanges.value !== null)
const analysis = computed(() => {
  const ranges = selectedRanges.value
  if (!ranges || !dateColumn.value || !measureColumn.value) return null
  return comparePeriods(
    props.table.rows as CsvRecord[],
    dateColumn.value,
    measureColumn.value,
    props.aggregation,
    ranges.current,
    ranges.previous,
    dimension.value || undefined
  )
})
const chartDomain = computed(() => {
  const values = (analysis.value?.groups ?? []).flatMap(item => [item.currentValue, item.previousValue]).filter(Number.isFinite)
  const low = values.reduce((minimum, value) => Math.min(minimum, value), 0)
  const high = values.reduce((maximum, value) => Math.max(maximum, value), 0)
  return low === high ? { low: -1, high: 1 } : { low, high }
})
const zeroX = computed(() => 190 + ((0 - chartDomain.value.low) / (chartDomain.value.high - chartDomain.value.low)) * 500)
const chartHeight = computed(() => Math.max(56, (analysis.value?.groups.length ?? 0) * 44 + 24))

function setDefaultRanges(): void {
  if (!dateColumn.value) return
  const end = props.table.rows.reduce<number | null>((latest, row) => {
    const date = dateValue(row[dateColumn.value] ?? '')
    return date === null ? latest : Math.max(latest ?? date, date)
  }, null)
  if (end === null) return
  const days = Math.max(1, Math.floor(props.defaultPeriod))
  const start = addDays(end, -(days - 1))
  currentStart.value = inputDate(start)
  currentEnd.value = inputDate(end)
  previousEnd.value = inputDate(addDays(start, -1))
  previousStart.value = inputDate(addDays(start, -days))
}

function usePreviousEqualPeriod(): void {
  const from = dateValue(currentStart.value)
  const to = dateValue(currentEnd.value)
  if (from === null || to === null || from > to) return
  const days = Math.floor((to - from) / 86_400_000) + 1
  previousEnd.value = inputDate(addDays(from, -1))
  previousStart.value = inputDate(addDays(from, -days))
}

function rangeDays(start: string, end: string): number {
  const from = dateValue(start)
  const to = dateValue(end)
  return from === null || to === null || from > to ? 0 : Math.floor((to - from) / 86_400_000) + 1
}

function rangeLabel(start: string, end: string): string {
  return `${start} 至 ${end}（${rangeDays(start, end)} 天）`
}

function inputDate(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10)
}

function addDays(timestamp: number, days: number): number {
  return timestamp + days * 86_400_000
}

function formatValue(value: number | null): string {
  return value === null ? '无数据' : value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

function formatSigned(value: number | null, status: PeriodComparisonStatus): string {
  if (value === null) return status === 'not-comparable' ? '不可比较' : '无数据'
  return `${value > 0 ? '+' : ''}${value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`
}

function formatPercent(value: number | null, status: PeriodComparisonStatus, baseline: number | null): string {
  if (status === 'no-data') return '无数据'
  if (status === 'not-comparable') return baseline === 0 ? '不适用（对照值为 0）' : '不可比较'
  if (value === null) return '无数据'
  return `${value > 0 ? '+' : ''}${value.toLocaleString('zh-CN', { maximumFractionDigits: 1 })}%`
}

function changeClass(value: number | null): string {
  return value === null ? '' : value > 0 ? 'is-positive' : value < 0 ? 'is-negative' : 'is-neutral'
}

function barX(value: number): number {
  return 190 + ((Math.min(0, value) - chartDomain.value.low) / (chartDomain.value.high - chartDomain.value.low)) * 500
}

function barWidth(value: number): number {
  return Math.abs(value) / (chartDomain.value.high - chartDomain.value.low) * 500
}

function downloadHtml(): void {
  const result = analysis.value
  if (!result || !dimension.value || !result.groups.length) return
  const html = buildPeriodComparisonHtml({
    title: props.sourceName.replace(/\.csv$/i, '') || '周期比较报告',
    metricLabel: measureColumn.value,
    aggregationLabel: aggregationLabel.value,
    dimension: dimension.value,
    currentRange: rangeLabel(currentStart.value, currentEnd.value),
    previousRange: rangeLabel(previousStart.value, previousEnd.value),
    currentTotal: result.currentTotal,
    previousTotal: result.previousTotal,
    change: result.change,
    changePercent: result.changePercent,
    changeStatus: result.changeStatus,
    changePercentStatus: result.changePercentStatus,
    groups: result.groups
  })
  const blobUrl = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = blobUrl
  link.download = `${safeFilename(props.sourceName.replace(/\.csv$/i, ''))}-周期比较.html`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
}

function safeFilename(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, '-').trim() || '周期比较报告'
}
</script>

<style scoped>
.period-comparison { margin: 20px 0 28px; padding: 24px; border: 1px solid var(--csv-border); border-radius: 18px; background: var(--csv-panel); color: var(--csv-text); }
.panel-heading,.section-heading { display: flex; align-items: center; justify-content: space-between; gap: 20px; }
.panel-heading h2,.section-heading h3 { margin: 0; }
.panel-heading p,.description,.helper-note { color: var(--csv-muted); }
.eyebrow { margin: 0 0 6px; color: var(--csv-accent); font-size: 11px; font-weight: 700; letter-spacing: .12em; }
.description { margin: 8px 0 0; font-size: 13px; }
.close-button,.secondary-button,.primary-button { min-height: 38px; padding: 8px 13px; border: 1px solid var(--csv-border); border-radius: 9px; background: var(--csv-panel-raised); color: var(--csv-text); cursor: pointer; }
.primary-button { background: var(--csv-accent); color: #06202b; font-weight: 700; }
.primary-button:disabled { opacity: .5; cursor: not-allowed; }
.controls { display: grid; grid-template-columns: repeat(4, minmax(150px, 1fr)); gap: 14px; margin: 20px 0; }
.controls > label,.period-fields label { display: grid; gap: 7px; color: var(--csv-soft); font-size: 12px; }
.controls select,.period-fields input { width: 100%; min-height: 38px; padding: 7px 10px; border: 1px solid var(--csv-border); border-radius: 8px; background: var(--csv-bg); color: var(--csv-text); }
.aggregation-label { align-self: end; padding: 11px 12px; color: var(--csv-soft); font-size: 13px; }
.period-fields { display: flex; flex-wrap: wrap; align-items: end; gap: 12px; min-width: 0; margin: 0; padding: 12px; border: 1px solid var(--csv-border); border-radius: 10px; }
.period-fields legend { padding: 0 6px; color: var(--csv-accent); font-size: 12px; font-weight: 700; }
.period-fields label { flex: 1 1 130px; }
.summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin: 18px 0; }
.summary-stat { display: flex; min-height: 100px; flex-direction: column; justify-content: center; gap: 6px; padding: 15px; border: 1px solid var(--csv-border); border-radius: 12px; background: var(--csv-panel-raised); }
.summary-stat > span { color: var(--csv-muted); font-size: 11px; }
.summary-stat strong { font-size: 22px; }
.summary-stat small { color: var(--csv-muted); font-size: 10px; }
.is-positive { color: #34d399; }.is-negative { color: #fb7185; }.is-neutral { color: var(--csv-soft); }
.notice { padding: 11px 13px; border-left: 3px solid #fbbf24; border-radius: 6px; background: rgba(251,191,36,.08); color: var(--csv-soft); font-size: 13px; }
.chart-panel,.table-panel { margin-top: 18px; padding: 18px; border: 1px solid var(--csv-border); border-radius: 12px; background: rgba(4, 12, 26, .45); }
.section-heading h3 { font-size: 16px; }
.chart-legend { display: flex; align-items: center; gap: 7px; color: var(--csv-muted); font-size: 11px; }
.chart-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 3px; }.legend-current { background: #22d3ee; }.legend-previous { background: #818cf8; }
.comparison-chart { display: block; width: 100%; max-height: 600px; margin-top: 14px; overflow: visible; }
.chart-axis { stroke: rgba(148,163,184,.45); stroke-dasharray: 4 4; }.group-label,.group-change { fill: var(--csv-soft); font-size: 12px; }.bar-current { fill: #22d3ee; }.bar-previous { fill: #818cf8; }
.table-scroll { margin-top: 12px; overflow-x: auto; }
table { width: 100%; border-collapse: collapse; text-align: left; font-size: 12px; }
th,td { padding: 10px 12px; border-bottom: 1px solid var(--csv-border); white-space: nowrap; }
thead th { color: var(--csv-muted); font-size: 10px; font-weight: 700; }
.total-row { font-weight: 700; }.helper-note,.empty-state { margin: 12px 0 0; color: var(--csv-muted); font-size: 12px; }
@media (max-width: 900px) { .controls { grid-template-columns: repeat(2, minmax(130px, 1fr)); }.summary { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 560px) { .period-comparison { padding: 16px; }.panel-heading,.section-heading { align-items: start; flex-direction: column; }.controls,.summary { grid-template-columns: 1fr; }.aggregation-label { align-self: start; padding-left: 0; } }
</style>
