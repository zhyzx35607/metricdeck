<template>
  <section class="segment-change" data-testid="segment-change" :aria-label="`Explain change in ${measure}`">
    <header class="change-header">
      <div>
        <p class="eyebrow">MetricDeck · contribution analysis</p>
        <h2>Explain change in {{ measure }}</h2>
        <p class="change-description">See which {{ dimension.toLowerCase() }} values account for the metric's movement.</p>
      </div>
      <button type="button" class="close-button" aria-label="Close contribution analysis" @click="emit('close')">×</button>
    </header>

    <div class="change-controls" aria-label="Contribution analysis settings">
      <label>
        Date column
        <select v-model="dateColumn" data-testid="segment-change-date-column">
          <option v-for="column in availableDateColumns" :key="column" :value="column">{{ column }}</option>
        </select>
      </label>
      <label>
        Current period
        <select v-model="currentPeriod" data-testid="segment-change-current-period" @change="ensureDifferentPeriods('current')">
          <option v-for="period in periods" :key="period" :value="period">{{ period }}</option>
        </select>
      </label>
      <label>
        Comparison period
        <select v-model="comparisonPeriod" data-testid="segment-change-comparison-period" @change="ensureDifferentPeriods('comparison')">
          <option v-for="period in periods" :key="period" :value="period">{{ period }}</option>
        </select>
      </label>
      <label>
        Segment by
        <select v-model="dimension" data-testid="segment-change-dimension">
          <option v-for="column in dimensionColumns" :key="column" :value="column">{{ column }}</option>
        </select>
      </label>
    </div>

    <template v-if="analysis">
      <section class="change-summary" aria-label="Metric change summary">
        <div class="summary-stat">
          <span>{{ analysis.currentPeriod }}</span>
          <strong>{{ formatValue(analysis.currentTotal) }}</strong>
        </div>
        <div class="summary-stat">
          <span>{{ analysis.previousPeriod }}</span>
          <strong>{{ formatValue(analysis.previousTotal) }}</strong>
        </div>
        <div class="summary-stat total-change">
          <span>Total change</span>
          <strong data-testid="segment-change-total-change" :class="changeClass(analysis.totalChange)">{{ formatSigned(analysis.totalChange) }}</strong>
        </div>
        <div class="summary-note">Segment contributions add up to the total change.</div>
      </section>

      <section class="contribution-chart-panel" aria-label="Ranked contribution chart">
        <div class="section-heading">
          <div><p class="eyebrow">Ranked contribution</p><h3>{{ dimension }} · {{ analysis.currentPeriod }} vs {{ analysis.previousPeriod }}</h3></div>
          <span>Negative ← Change → Positive</span>
        </div>
        <svg
          v-if="rankedSegments.length"
          class="contribution-chart"
          data-testid="segment-change-chart"
          :viewBox="`0 0 900 ${chartHeight}`"
          role="img"
          :aria-label="`Ranked contribution chart for ${measure} by ${dimension}`"
        >
          <line class="chart-axis" x1="450" y1="16" x2="450" :y2="chartHeight - 22" />
          <g v-for="(item, index) in rankedSegments" :key="item.value">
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
          <text class="axis-label" x="420" :y="chartHeight - 5" text-anchor="end">Decrease</text>
          <text class="axis-label" x="480" :y="chartHeight - 5">Increase</text>
        </svg>
        <p v-else class="empty-analysis">No segment values are available for these periods.</p>
      </section>

      <section class="contribution-table-panel" aria-label="Segment contribution details">
        <div class="section-heading">
          <div><p class="eyebrow">Segment detail</p><h3>{{ analysis.segments.length }} segments</h3></div>
          <button
            type="button"
            class="secondary-button"
            data-testid="segment-change-export-csv"
            @click="downloadCsv"
          >Download CSV</button>
        </div>
        <div class="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col" :aria-sort="sortAria('value')"><button type="button" @click="setSort('value')">{{ dimension }}{{ sortMark('value') }}</button></th>
                <th scope="col" :aria-sort="sortAria('currentValue')"><button type="button" @click="setSort('currentValue')">{{ analysis.currentPeriod }}{{ sortMark('currentValue') }}</button></th>
                <th scope="col" :aria-sort="sortAria('previousValue')"><button type="button" @click="setSort('previousValue')">{{ analysis.previousPeriod }}{{ sortMark('previousValue') }}</button></th>
                <th scope="col" :aria-sort="sortAria('change')"><button type="button" @click="setSort('change')">Change{{ sortMark('change') }}</button></th>
                <th scope="col" :aria-sort="sortAria('contribution')"><button type="button" @click="setSort('contribution')">Contribution{{ sortMark('contribution') }}</button></th>
                <th scope="col">Rows</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in sortedSegments" :key="item.value" :data-testid="`segment-contribution-${item.value}`">
                <th scope="row">{{ item.value }}</th>
                <td>{{ formatValue(item.currentValue) }}</td>
                <td>{{ formatValue(item.previousValue) }}</td>
                <td :class="changeClass(item.change)">{{ formatSigned(item.change) }}</td>
                <td :class="changeClass(item.contribution)">
                  {{ formatSigned(item.contribution) }}
                  <small v-if="item.contributionPercent !== null">{{ formatPercent(item.contributionPercent) }}</small>
                </td>
                <td>
                  <button
                    type="button"
                    class="drill-button"
                    :data-testid="`segment-drill-${item.value}`"
                    :aria-expanded="drilledSegment === item.value"
                    @click="toggleDrill(item.value)"
                  >{{ item.currentRows.length + item.previousRows.length }} rows</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section v-if="drilled" class="drillthrough-panel" data-testid="segment-drillthrough" aria-label="Contributing source rows">
        <div class="section-heading">
          <div><p class="eyebrow">Source rows · {{ dimension }}: {{ drilled.value }}</p><h3>{{ drilled.currentRows.length + drilled.previousRows.length }} contributing rows</h3></div>
          <button type="button" class="secondary-button" @click="drilledSegment = ''">Close rows</button>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr><th scope="col">Period</th><th v-for="header in table.headers" :key="header" scope="col">{{ header }}</th></tr></thead>
            <tbody>
              <tr v-for="entry in drilledRows" :key="`${entry.period}-${entry.index}`">
                <th scope="row">{{ entry.period }}</th>
                <td v-for="header in table.headers" :key="header">{{ entry.row[header] }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <footer class="analysis-actions">
        <p v-if="saveMessage" role="status">{{ saveMessage }}</p>
        <button type="button" class="primary-button" data-testid="segment-change-save-card" @click="saveAsCard">Save analysis as dashboard card</button>
      </footer>
    </template>
    <p v-else class="empty-analysis" role="status">Choose two different periods with dated metric values to compare.</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { dateColumns, numericColumns, type CsvTable } from '../csv-scorecards/data'
import { compareSegmentChanges, discoverPeriods } from './calculations'

export interface SavedSegmentContribution {
  value: string
  currentValue: number
  previousValue: number
  change: number
  contributionPercent: number | null
}

export interface SavedSegmentChangeCard {
  measureColumn: string
  dateColumn: string
  dimension: string
  currentPeriod: string
  previousPeriod: string
  currentTotal: number
  previousTotal: number
  totalChange: number
  segments: SavedSegmentContribution[]
}

type SortKey = 'value' | 'currentValue' | 'previousValue' | 'change' | 'contribution'

const props = defineProps<{
  table: CsvTable
  measureColumn: string
  initialDateColumn: string
}>()

const emit = defineEmits<{
  close: []
  'save-card': [analysis: SavedSegmentChangeCard]
}>()

const dateColumn = ref(props.initialDateColumn)
const measure = computed(() => props.measureColumn)
const dimension = ref('')
const currentPeriod = ref('')
const comparisonPeriod = ref('')
const drilledSegment = ref('')
const saveMessage = ref('')
const sortKey = ref<SortKey>('contribution')
const sortDirection = ref<'asc' | 'desc'>('desc')

const availableDateColumns = computed(() => dateColumns(props.table))
const periods = computed(() => discoverPeriods(props.table, dateColumn.value))
const dimensionColumns = computed(() => props.table.headers.filter(column =>
  column !== dateColumn.value && column !== measure.value &&
  !numericColumns(props.table).includes(column) && !availableDateColumns.value.includes(column)
))

watch([periods, dateColumn], () => {
  const choices = periods.value
  if (!choices.includes(currentPeriod.value)) currentPeriod.value = choices.at(-1) ?? ''
  if (!choices.includes(comparisonPeriod.value) || comparisonPeriod.value === currentPeriod.value) {
    comparisonPeriod.value = choices.filter(period => period !== currentPeriod.value).at(-1) ?? ''
  }
}, { immediate: true })

watch(dimensionColumns, (columns) => {
  if (!columns.includes(dimension.value)) dimension.value = columns[0] ?? ''
}, { immediate: true })

watch([currentPeriod, comparisonPeriod, dimension, dateColumn], () => {
  drilledSegment.value = ''
  saveMessage.value = ''
})

const analysis = computed(() => {
  if (!dateColumn.value || !dimension.value || !currentPeriod.value || !comparisonPeriod.value || currentPeriod.value === comparisonPeriod.value) return null
  return compareSegmentChanges(
    props.table,
    dateColumn.value,
    measure.value,
    dimension.value,
    currentPeriod.value,
    comparisonPeriod.value
  )
})

const rankedSegments = computed(() => [...(analysis.value?.segments ?? [])]
  .sort((left, right) => Math.abs(right.contribution) - Math.abs(left.contribution) || left.value.localeCompare(right.value)))

const sortedSegments = computed(() => [...(analysis.value?.segments ?? [])].sort((left, right) => {
  const a = left[sortKey.value]
  const b = right[sortKey.value]
  const compare = typeof a === 'string' && typeof b === 'string'
    ? a.localeCompare(b)
    : (a as number) - (b as number)
  return compare * (sortDirection.value === 'asc' ? 1 : -1)
}))

const chartHeight = computed(() => Math.max(105, 48 + rankedSegments.value.length * 36))
const maxContribution = computed(() => Math.max(0, ...rankedSegments.value.map(item => Math.abs(item.contribution))) || 1)
const drilled = computed(() => analysis.value?.segments.find(item => item.value === drilledSegment.value))
const drilledRows = computed(() => {
  if (!drilled.value || !analysis.value) return []
  return [
    ...drilled.value.previousRows.map((row, index) => ({ row, index, period: analysis.value!.previousPeriod })),
    ...drilled.value.currentRows.map((row, index) => ({ row, index, period: analysis.value!.currentPeriod }))
  ]
})

function setSort(key: SortKey): void {
  if (sortKey.value === key) sortDirection.value = sortDirection.value === 'asc' ? 'desc' : 'asc'
  else {
    sortKey.value = key
    sortDirection.value = key === 'value' ? 'asc' : 'desc'
  }
}

function sortMark(key: SortKey): string {
  return sortKey.value === key ? (sortDirection.value === 'asc' ? ' ↑' : ' ↓') : ''
}

function sortAria(key: SortKey): 'ascending' | 'descending' | 'none' {
  return sortKey.value === key ? (sortDirection.value === 'asc' ? 'ascending' : 'descending') : 'none'
}

function toggleDrill(value: string): void {
  drilledSegment.value = drilledSegment.value === value ? '' : value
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
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(value)
}

function formatSigned(value: number): string {
  return `${value > 0 ? '+' : ''}${formatValue(value)}`
}

function formatPercent(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`
}

function changeClass(value: number): string {
  return value > 0 ? 'is-positive' : value < 0 ? 'is-negative' : 'is-neutral'
}

function saveAsCard(): void {
  if (!analysis.value) return
  emit('save-card', {
    measureColumn: measure.value,
    dateColumn: dateColumn.value,
    dimension: dimension.value,
    currentPeriod: analysis.value.currentPeriod,
    previousPeriod: analysis.value.previousPeriod,
    currentTotal: analysis.value.currentTotal,
    previousTotal: analysis.value.previousTotal,
    totalChange: analysis.value.totalChange,
    segments: analysis.value.segments.map(({ value, currentValue, previousValue, change, contributionPercent }) => ({ value, currentValue, previousValue, change, contributionPercent }))
  })
  saveMessage.value = 'Analysis saved to the dashboard canvas.'
}

function downloadCsv(): void {
  if (!analysis.value) return
  const columns = [`Segment: ${dimension.value}`, `${analysis.value.currentPeriod} value`, `${analysis.value.previousPeriod} value`, 'Change', 'Contribution', 'Contribution percent']
  const rows = analysis.value.segments.map(item => [
    item.value, item.currentValue, item.previousValue, item.change, item.contribution,
    item.contributionPercent === null ? '' : item.contributionPercent
  ])
  rows.push(['TOTAL', analysis.value.currentTotal, analysis.value.previousTotal, analysis.value.totalChange, analysis.value.totalChange, ''])
  const csv = [columns, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${safeFilename(measure.value)}-by-${safeFilename(dimension.value)}-contributions.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

function ensureDifferentPeriods(changed: 'current' | 'comparison'): void {
  if (currentPeriod.value !== comparisonPeriod.value) return
  const alternative = periods.value.filter(period => period !== currentPeriod.value).at(-1) ?? ''
  if (changed === 'current') comparisonPeriod.value = alternative
  else currentPeriod.value = alternative
}

function csvCell(value: string | number): string {
  const text = String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function safeFilename(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'metric'
}
</script>

<style scoped>
.segment-change { display: grid; gap: 18px; color: var(--csv-text, #f8fafc); }
.change-header,.section-heading,.analysis-actions { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.change-header h2 { margin: 3px 0 6px; font-size: clamp(22px, 3vw, 30px); }
.change-description { margin: 0; color: var(--csv-muted, #91a4bd); font-size: 13px; }
.eyebrow { margin: 0; color: var(--csv-muted, #91a4bd); font: 700 10px ui-monospace, monospace; letter-spacing: .12em; text-transform: uppercase; }
.close-button { width: 34px; height: 34px; border: 1px solid var(--csv-border, #263b54); border-radius: 8px; background: transparent; color: inherit; font-size: 23px; cursor: pointer; }
.change-controls { display: grid; grid-template-columns: repeat(4, minmax(130px, 1fr)); gap: 12px; padding: 14px; border: 1px solid var(--csv-border, #263b54); border-radius: 12px; background: var(--csv-panel, #0f1c2f); }
.change-controls label { display: grid; gap: 6px; color: var(--csv-muted, #91a4bd); font-size: 11px; font-weight: 600; }
.change-controls select { width: 100%; min-width: 0; border: 1px solid var(--csv-border, #263b54); border-radius: 7px; background: var(--csv-panel-raised, #13203a); color: var(--csv-text, #f8fafc); padding: 9px 10px; font: inherit; }
.change-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(190px, 1.35fr); gap: 1px; overflow: hidden; border: 1px solid var(--csv-border, #263b54); border-radius: 12px; background: var(--csv-border, #263b54); }
.summary-stat,.summary-note { display: grid; align-content: center; gap: 7px; min-height: 78px; padding: 14px 16px; background: var(--csv-panel, #0f1c2f); }
.summary-stat span { color: var(--csv-muted, #91a4bd); font-size: 11px; }
.summary-stat strong { font-size: 21px; font-variant-numeric: tabular-nums; }
.summary-note { color: var(--csv-muted, #91a4bd); font-size: 12px; }
.is-positive { color: #34d399; }.is-negative { color: #fb7185; }.is-neutral { color: var(--csv-soft, #cbd5e1); }
.contribution-chart-panel,.contribution-table-panel,.drillthrough-panel { padding: 16px; border: 1px solid var(--csv-border, #263b54); border-radius: 12px; background: var(--csv-panel, #0f1c2f); }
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
thead button { padding: 0; border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; }
tbody th { color: var(--csv-text, #f8fafc); font-weight: 650; }
td { color: var(--csv-soft, #cbd5e1); font-variant-numeric: tabular-nums; }
td small { display: block; margin-top: 2px; color: var(--csv-muted, #91a4bd); font-size: 10px; }
.secondary-button,.primary-button,.drill-button { border: 1px solid var(--csv-border, #34465e); border-radius: 7px; background: var(--csv-panel-raised, #13203a); color: var(--csv-text, #f8fafc); padding: 8px 11px; font-size: 11px; font-weight: 650; cursor: pointer; }
.primary-button { border-color: transparent; background: var(--csv-accent, #22d3ee); color: #06101f; }
.drill-button { padding: 5px 8px; color: var(--csv-accent, #22d3ee); }
.drillthrough-panel { border-color: var(--csv-accent, #22d3ee); }
.analysis-actions { justify-content: flex-end; }
.analysis-actions p { margin: 0 auto 0 0; color: var(--csv-muted, #91a4bd); font-size: 11px; }
.empty-analysis { margin: 0; padding: 18px; border: 1px dashed var(--csv-border, #34465e); border-radius: 10px; color: var(--csv-muted, #91a4bd); }
@media (max-width: 760px) {
  .change-controls { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .change-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .summary-note { grid-column: span 2; }
  .section-heading { align-items: flex-start; flex-direction: column; }
}
</style>
