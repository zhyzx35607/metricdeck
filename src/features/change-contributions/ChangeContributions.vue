<template>
  <section class="change-contributions" data-testid="change-contributions" aria-labelledby="contributions-title">
    <header class="panel-heading">
      <div>
        <p class="eyebrow">MetricDeck · 变化拆解</p>
        <h2 id="contributions-title">找出指标涨跌的来源</h2>
        <p class="description">选择两个日期区间和一个分类字段，查看各类别对总变化的贡献。</p>
      </div>
      <button type="button" class="close-button" data-testid="contribution-close" @click="emit('close')">返回指标卡</button>
    </header>

    <div class="controls" aria-label="变化拆解设置">
      <label>
        日期字段
        <select v-model="dateColumn" data-testid="contribution-date-column">
          <option v-for="column in availableDateColumns" :key="column" :value="column">{{ column }}</option>
        </select>
      </label>
      <label>
        指标算法
        <select v-model="metricType" data-testid="contribution-metric-type">
          <option value="sum">求和</option>
          <option value="count">记录数</option>
          <option value="average">均值</option>
          <option value="ratio">比例</option>
        </select>
      </label>
      <label v-if="metricType !== 'count'">
        数值字段
        <select v-model="measureColumn" data-testid="contribution-measure-column">
          <option v-for="column in numericMeasureColumns" :key="column" :value="column">{{ column }}</option>
        </select>
      </label>
      <label>
        分类字段
        <select v-model="dimension" data-testid="contribution-dimension">
          <option v-for="column in dimensionColumns" :key="column" :value="column">{{ column }}</option>
        </select>
      </label>
      <fieldset class="period-fields">
        <legend>当前期间</legend>
        <label>开始日期<input v-model="currentStart" type="date" data-testid="contribution-current-start" /></label>
        <label>结束日期<input v-model="currentEnd" type="date" data-testid="contribution-current-end" /></label>
      </fieldset>
      <fieldset class="period-fields">
        <legend>对比期间</legend>
        <label>开始日期<input v-model="previousStart" type="date" data-testid="contribution-previous-start" /></label>
        <label>结束日期<input v-model="previousEnd" type="date" data-testid="contribution-previous-end" /></label>
      </fieldset>
    </div>

    <p v-if="isUnsupportedMetric" class="notice" role="status">
      均值、比例等指标暂不支持变化贡献拆解。请选择“求和”或“记录数”，避免使用不适用的算法。
    </p>
    <p v-else-if="!availableDateColumns.length" class="notice" role="status">没有识别到日期字段，请检查导入的数据。</p>
    <p v-else-if="!dimensionColumns.length" class="notice" role="status">没有可用的分类字段，请检查导入的数据。</p>
    <p v-else-if="metricType === 'sum' && !numericMeasureColumns.length" class="notice" role="status">求和需要一个可识别的数值字段。</p>
    <p v-else-if="dateRangesOverlap" class="notice" data-testid="contribution-overlap-note" role="status">两期日期区间不能重叠，请调整日期后再拆解。</p>
    <p v-else-if="!validRanges" class="notice" role="status">请为两期分别选择有效的开始和结束日期。</p>

    <template v-else-if="analysis">
      <section class="summary" aria-label="两期指标变化">
        <div class="summary-stat">
          <span>{{ dateRangeLabel(currentStart, currentEnd) }}</span>
          <strong data-testid="contribution-current-total">{{ formatValue(analysis.currentTotal) }}</strong>
        </div>
        <div class="summary-stat">
          <span>{{ dateRangeLabel(previousStart, previousEnd) }}</span>
          <strong data-testid="contribution-previous-total">{{ formatValue(analysis.previousTotal) }}</strong>
        </div>
        <div class="summary-stat total-change">
          <span>净变化</span>
          <strong data-testid="contribution-total-change" :class="changeClass(analysis.totalChange)">{{ formatSigned(analysis.totalChange) }}</strong>
        </div>
      </section>

      <p v-if="hasOffsettingChanges" class="notice" data-testid="contribution-zero-net-note">
        两期总值相同，但部分分类有增有减；下方仍列出实际变化明细。
      </p>
      <p v-else class="helper-note">各分类贡献之和等于净变化。仅出现在一期的分类会以另一期间数值为 0 列出。</p>

      <section class="chart-panel" aria-label="分类贡献正负图">
        <div class="section-heading">
          <div><p class="eyebrow">贡献排序</p><h3>{{ dimension }} · {{ metricLabel }}</h3></div>
          <span>下降 ← 变化 → 上升</span>
        </div>
        <svg
          v-if="analysis.segments.length"
          class="contribution-chart"
          data-testid="contribution-chart"
          :viewBox="`0 0 900 ${chartHeight}`"
          role="img"
          :aria-label="`${dimension}分类的指标变化贡献图`"
        >
          <line class="chart-axis" x1="450" y1="16" x2="450" :y2="chartHeight - 22" />
          <g v-for="(item, index) in analysis.segments" :key="item.value">
            <text class="segment-label" x="12" :y="34 + index * 36">{{ chartLabel(item.value) }}</text>
            <rect
              :x="barX(item.contribution)"
              :y="21 + index * 36"
              :width="barWidth(item.contribution)"
              height="20"
              rx="4"
              :class="item.contribution >= 0 ? 'bar-positive' : 'bar-negative'"
            >
              <title>{{ item.value }} · {{ formatSigned(item.contribution) }}</title>
            </rect>
            <text
              class="bar-value"
              :x="barValueX(item.contribution)"
              :y="35 + index * 36"
              :text-anchor="item.contribution < 0 ? 'end' : 'start'"
            >{{ formatSigned(item.contribution) }}</text>
          </g>
          <text class="axis-label" x="420" :y="chartHeight - 5" text-anchor="end">下降</text>
          <text class="axis-label" x="480" :y="chartHeight - 5">上升</text>
        </svg>
        <p v-else class="empty-state">这两个日期区间内没有可拆解的数据。</p>
      </section>

      <section class="table-panel" aria-label="分类贡献明细">
        <div class="section-heading">
          <div><p class="eyebrow">贡献明细</p><h3>{{ analysis.segments.length }} 个分类</h3></div>
          <button type="button" class="primary-button" data-testid="contribution-export-csv" :disabled="!analysis.segments.length" @click="downloadCsv">下载 CSV</button>
        </div>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{{ dimension }}</th>
                <th scope="col">当前期间</th>
                <th scope="col">对比期间</th>
                <th scope="col">变化 / 贡献</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in analysis.segments" :key="item.value" :data-testid="`contribution-row-${item.value}`">
                <th scope="row">
                  {{ item.value }}
                  <span
                    class="contribution-direction"
                    :class="changeClass(item.contribution)"
                    :aria-label="item.contribution > 0 ? '拉高总结果' : item.contribution < 0 ? '拉低总结果' : '没有变化'"
                  >{{ item.contribution > 0 ? '拉高' : item.contribution < 0 ? '拉低' : '持平' }}</span>
                </th>
                <td>{{ formatValue(item.currentValue) }}</td>
                <td>{{ formatValue(item.previousValue) }}</td>
                <td :class="changeClass(item.contribution)">{{ formatSigned(item.contribution) }}</td>
              </tr>
              <tr class="total-row">
                <th scope="row">合计</th>
                <td>{{ formatValue(analysis.currentTotal) }}</td>
                <td>{{ formatValue(analysis.previousTotal) }}</td>
                <td :class="changeClass(analysis.totalChange)">{{ formatSigned(analysis.totalChange) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { dateColumns, dateValue, numericColumns, type CsvRecord, type CsvTable } from '../csv-scorecards/data'
import { compareContributions, type ContributionMetricType } from './calculations'

const props = withDefaults(defineProps<{
  table: CsvTable
  initialDateColumn?: string
  initialMeasureColumn?: string
  initialMetricType?: ContributionMetricType
  initialDimension?: string
  /** 传入已有筛选后的行；省略时使用完整数据集。 */
  filteredRows?: CsvRecord[]
}>(), {
  initialDateColumn: '',
  initialMeasureColumn: '',
  initialMetricType: 'sum',
  initialDimension: ''
})
const emit = defineEmits<{ close: [] }>()

const availableDateColumns = computed(() => dateColumns(props.table))
const numericMeasureColumns = computed(() => numericColumns(props.table))
const rows = computed(() => props.filteredRows ?? props.table.rows)
const dateColumn = ref(availableDateColumns.value.includes(props.initialDateColumn)
  ? props.initialDateColumn
  : availableDateColumns.value[0] ?? '')
const metricType = ref<ContributionMetricType>(props.initialMetricType)
const measureColumn = ref(numericMeasureColumns.value.includes(props.initialMeasureColumn)
  ? props.initialMeasureColumn
  : numericMeasureColumns.value[0] ?? '')
const dimensionColumns = computed(() => props.table.headers.filter(column =>
  column !== dateColumn.value && column !== measureColumn.value &&
  !availableDateColumns.value.includes(column)
))
const dimension = ref(dimensionColumns.value.includes(props.initialDimension)
  ? props.initialDimension
  : dimensionColumns.value[0] ?? '')
const currentStart = ref('')
const currentEnd = ref('')
const previousStart = ref('')
const previousEnd = ref('')

watch([dateColumn, rows], setDefaultRanges, { immediate: true })
watch(dimensionColumns, columns => {
  if (!columns.includes(dimension.value)) dimension.value = columns[0] ?? ''
}, { immediate: true })
watch(numericMeasureColumns, columns => {
  if (!columns.includes(measureColumn.value)) measureColumn.value = columns[0] ?? ''
}, { immediate: true })

const isUnsupportedMetric = computed(() => metricType.value !== 'sum' && metricType.value !== 'count')
const metricLabel = computed(() => metricType.value === 'count' ? '记录数' : measureColumn.value)
const rangeValues = computed(() => {
  const currentFrom = dateValue(currentStart.value)
  const currentTo = dateValue(currentEnd.value)
  const previousFrom = dateValue(previousStart.value)
  const previousTo = dateValue(previousEnd.value)
  if (currentFrom === null || currentTo === null || previousFrom === null || previousTo === null) return null
  if (currentFrom > currentTo || previousFrom > previousTo) return null
  return { current: [currentFrom, currentTo] as [number, number], previous: [previousFrom, previousTo] as [number, number] }
})
const dateRangesOverlap = computed(() => {
  const selectedRanges = rangeValues.value
  if (!selectedRanges) return false
  return selectedRanges.current[0] <= selectedRanges.previous[1] && selectedRanges.previous[0] <= selectedRanges.current[1]
})
const ranges = computed(() => dateRangesOverlap.value ? null : rangeValues.value)
const validRanges = computed(() => ranges.value !== null)
const analysis = computed(() => {
  const selectedRanges = ranges.value
  if ((metricType.value !== 'sum' && metricType.value !== 'count') || !dateColumn.value || !dimension.value || !selectedRanges) return null
  if (metricType.value === 'sum' && !measureColumn.value) return null
  return compareContributions(
    rows.value,
    dateColumn.value,
    dimension.value,
    metricType.value,
    selectedRanges.current,
    selectedRanges.previous,
    measureColumn.value
  )
})
const maxContribution = computed(() => Math.max(0, ...(analysis.value?.segments ?? []).map(item => Math.abs(item.contribution))) || 1)
const chartHeight = computed(() => Math.max(105, 48 + (analysis.value?.segments.length ?? 0) * 36))
const hasOffsettingChanges = computed(() => {
  const result = analysis.value
  return Boolean(result && result.totalChange === 0 && result.segments.some(item => item.contribution !== 0))
})

function setDefaultRanges(): void {
  const timestamps = rows.value.flatMap(row => {
    const value = dateValue(row[dateColumn.value] ?? '')
    return value === null ? [] : [value]
  })
  if (!timestamps.length) {
    currentStart.value = ''
    currentEnd.value = ''
    previousStart.value = ''
    previousEnd.value = ''
    return
  }
  const latest = Math.max(...timestamps)
  currentEnd.value = inputDate(latest)
  currentStart.value = inputDate(latest - 29 * 86_400_000)
  previousEnd.value = inputDate(latest - 30 * 86_400_000)
  previousStart.value = inputDate(latest - 59 * 86_400_000)
}

function inputDate(timestamp: number): string {
  return new Date(timestamp).toISOString().slice(0, 10)
}

function dateRangeLabel(start: string, end: string): string {
  return start === end ? start : `${start} 至 ${end}`
}

function barWidth(value: number): number {
  return 220 * Math.abs(value) / maxContribution.value
}

function barX(value: number): number {
  return value < 0 ? 450 - barWidth(value) : 450
}

function barValueX(value: number): number {
  return value < 0 ? barX(value) - 7 : barX(value) + barWidth(value) + 7
}

function chartLabel(value: string): string {
  return value.length > 27 ? `${value.slice(0, 24)}…` : value
}

function formatValue(value: number): string {
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

function formatSigned(value: number): string {
  return `${value > 0 ? '+' : ''}${formatValue(value)}`
}

function changeClass(value: number): string {
  return value > 0 ? 'is-positive' : value < 0 ? 'is-negative' : 'is-neutral'
}

function downloadCsv(): void {
  if (!analysis.value) return
  const csvRows: Array<Array<string | number>> = [
    ['分类字段', dimension.value, '', ''],
    ['分类', `${currentStart.value} 至 ${currentEnd.value}`, `${previousStart.value} 至 ${previousEnd.value}`, '变化 / 贡献'],
    ...analysis.value.segments.map(item => [item.value, item.currentValue, item.previousValue, item.contribution]),
    ['合计', analysis.value.currentTotal, analysis.value.previousTotal, analysis.value.totalChange]
  ]
  const csv = `\uFEFF${csvRows.map(row => row.map(csvCell).join(',')).join('\r\n')}`
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `变化拆解-${safeFilename(dimension.value)}-${metricType.value === 'count' ? '记录数' : safeFilename(measureColumn.value)}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function safeFilename(value: string): string {
  return value.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').trim() || '指标'
}
</script>

<style scoped>
.change-contributions { display: grid; gap: 16px; color: var(--csv-text, #f8fafc); }
.panel-heading,.section-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.panel-heading h2 { margin: 4px 0 6px; font-size: clamp(22px, 3vw, 30px); }
.description,.helper-note { margin: 0; color: var(--csv-muted, #91a4bd); font-size: 13px; }
.eyebrow { margin: 0; color: var(--csv-muted, #91a4bd); font: 700 10px ui-monospace, monospace; letter-spacing: .08em; }
.close-button { flex: 0 0 auto; border: 1px solid var(--csv-border, #263b54); border-radius: 7px; background: transparent; color: var(--csv-text, #f8fafc); padding: 8px 11px; font: inherit; font-size: 11px; cursor: pointer; }
.controls { display: grid; grid-template-columns: repeat(4, minmax(130px, 1fr)); gap: 12px; padding: 14px; border: 1px solid var(--csv-border, #263b54); border-radius: 12px; background: var(--csv-panel, #0f1c2f); }
.controls > label,.period-fields label { display: grid; align-content: start; gap: 6px; color: var(--csv-muted, #91a4bd); font-size: 11px; font-weight: 600; }
.controls select,.controls input { width: 100%; min-width: 0; border: 1px solid var(--csv-border, #263b54); border-radius: 7px; background: var(--csv-panel-raised, #13203a); color: var(--csv-text, #f8fafc); padding: 9px 10px; font: inherit; }
.period-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 0; padding: 8px; border: 1px solid var(--csv-border, #263b54); border-radius: 8px; }
.period-fields legend { padding: 0 5px; color: var(--csv-soft, #cbd5e1); font-size: 11px; font-weight: 650; }
.period-fields label { font-size: 10px; }
.period-fields input { padding: 7px; font-size: 11px; }
.summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1px; overflow: hidden; border: 1px solid var(--csv-border, #263b54); border-radius: 12px; background: var(--csv-border, #263b54); }
.summary-stat { display: grid; align-content: center; gap: 7px; min-height: 78px; padding: 14px 16px; background: var(--csv-panel, #0f1c2f); }
.summary-stat span { color: var(--csv-muted, #91a4bd); font-size: 11px; }
.summary-stat strong { font-size: 21px; font-variant-numeric: tabular-nums; }
.is-positive { color: #34d399; }.is-negative { color: #fb7185; }.is-neutral { color: var(--csv-soft, #cbd5e1); }
.notice { margin: 0; padding: 12px 14px; border: 1px solid var(--csv-border, #34465e); border-radius: 9px; color: var(--csv-soft, #cbd5e1); background: var(--csv-panel, #0f1c2f); font-size: 12px; }
.chart-panel,.table-panel { padding: 16px; border: 1px solid var(--csv-border, #263b54); border-radius: 12px; background: var(--csv-panel, #0f1c2f); }
.section-heading { margin-bottom: 10px; }
.section-heading h3 { margin: 4px 0 0; font-size: 15px; }
.section-heading > span { color: var(--csv-muted, #91a4bd); font-size: 11px; }
.contribution-chart { display: block; width: 100%; height: auto; max-height: 560px; overflow: visible; }
.chart-axis { stroke: var(--csv-border, #34465e); stroke-width: 1; stroke-dasharray: 3 4; }
.segment-label,.bar-value { fill: var(--csv-soft, #cbd5e1); font-size: 12px; dominant-baseline: middle; }
.bar-value { font-variant-numeric: tabular-nums; font-size: 11px; }
.bar-positive { fill: #10b981; }.bar-negative { fill: #f43f5e; }
.axis-label { fill: var(--csv-muted, #91a4bd); font-size: 10px; }
.table-scroll { width: 100%; overflow: auto; }
table { width: 100%; border-collapse: collapse; font-size: 12px; text-align: left; }
th,td { padding: 10px 9px; border-top: 1px solid var(--csv-border, #263b54); white-space: nowrap; }
thead th { color: var(--csv-muted, #91a4bd); font-size: 10px; font-weight: 600; }
tbody th { color: var(--csv-text, #f8fafc); font-weight: 650; }
.contribution-direction { display: inline-block; margin-left: 7px; border: 1px solid currentColor; border-radius: 999px; padding: 2px 6px; font-size: 9px; font-weight: 650; line-height: 1.2; }
td { color: var(--csv-soft, #cbd5e1); font-variant-numeric: tabular-nums; }
.total-row { font-weight: 700; background: var(--csv-panel-raised, #13203a); }
.primary-button { border: 0; border-radius: 7px; background: var(--csv-accent, #22d3ee); color: #06101f; padding: 8px 11px; font-size: 11px; font-weight: 650; cursor: pointer; }
.primary-button:disabled { cursor: not-allowed; opacity: .55; }
.empty-state { margin: 0; padding: 16px 0 2px; color: var(--csv-muted, #91a4bd); font-size: 12px; }
@media (max-width: 760px) {
  .controls { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .summary { grid-template-columns: 1fr; }
  .section-heading { align-items: flex-start; flex-direction: column; }
}
</style>
