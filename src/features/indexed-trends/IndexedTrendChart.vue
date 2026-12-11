<template>
  <section class="indexed-trend-panel" :data-testid="testId" @mouseleave="hoveredDate = null">
    <div v-if="showModeToggle" class="indexed-trend-controls">
      <button
        type="button"
        class="indexed-mode-button"
        data-testid="trend-indexed-toggle"
        :aria-pressed="enabled"
        :disabled="!enabled && (disabled || !dates.length)"
        @click="emit('update:enabled', !enabled)"
      >{{ enabled ? '切回原单位' : '基准对比' }}</button>
      <label class="indexed-baseline-field">
        <span>基准日</span>
        <select v-model="selectedBaselineDate" data-testid="trend-indexed-baseline" :disabled="disabled || !dates.length">
          <option v-for="date in dates" :key="date" :value="date">{{ date }}</option>
        </select>
      </label>
      <span class="indexed-mode-hint">各指标基准日均设为 100</span>
    </div>

    <p v-if="disabled && showModeToggle" class="indexed-status" data-testid="trend-indexed-status">
      返回趋势总览后可比较多项指标。
    </p>

    <template v-if="enabled">
      <p
        class="indexed-status"
        data-testid="trend-indexed-status"
        :data-unavailable-count="unavailableSeries.length"
      >
        基准日 {{ indexedResult.baselineDate }}。{{ unavailableSummary }}
      </p>

      <div v-if="dates.length" class="indexed-trend-chart">
        <div class="indexed-trend-legend" aria-label="基准对比图例">
          <span v-for="(series, index) in indexedResult.series" :key="series.id" class="indexed-legend-item">
            <i :class="`indexed-series-color-${index % 4}`" />{{ series.label }}
          </span>
        </div>
        <svg viewBox="0 0 680 250" role="img" :aria-label="`${title}基准对比趋势图`" data-testid="trend-indexed-svg">
          <g v-for="(tick, index) in yTicks" :key="index">
            <line x1="56" x2="652" :y1="tick.y" :y2="tick.y" class="indexed-grid-line" />
            <text x="48" :y="tick.y + 4" text-anchor="end" class="indexed-axis-label">{{ formatIndex(tick.value) }}</text>
          </g>
          <line x1="56" x2="652" :y1="baselineY" :y2="baselineY" class="indexed-baseline-line" />
          <text x="646" :y="baselineY - 5" text-anchor="end" class="indexed-baseline-label">基准 100</text>

          <g v-for="(series, seriesIndex) in indexedResult.series" :key="series.id">
            <path
              v-if="!series.unavailableReason"
              :d="seriesPath(seriesIndex)"
              fill="none"
              :class="`indexed-line indexed-series-color-${seriesIndex % 4}`"
              :data-series="series.label"
              data-testid="trend-indexed-line"
            />
            <circle
              v-for="point in series.points.filter(point => point.value !== null)"
              :key="`${series.id}-${point.date}`"
              :cx="xForDate(point.date)"
              :cy="yForValue(point.value!)"
              r="4"
              :class="`indexed-point indexed-series-color-${seriesIndex % 4}`"
              :data-series="series.label"
              :data-date="point.date"
              :data-value="point.value"
              :data-original-value="point.originalValue"
              :data-unit="series.unit"
              :aria-label="`${series.label}，${point.date}，相对值 ${formatIndex(point.value)}，原值 ${formatOriginal(point.originalValue, series.unit)}`"
              data-testid="trend-indexed-point"
              role="img"
              tabindex="0"
              @mouseenter="hoveredDate = point.date"
              @focus="hoveredDate = point.date"
            >
              <title>{{ pointTooltip(series.label, point.date, point.value, point.originalValue, series.unit) }}</title>
            </circle>
          </g>

          <g v-for="date in visibleAxisDates" :key="date">
            <text :x="xForDate(date)" y="241" text-anchor="middle" class="indexed-axis-label">{{ date }}</text>
          </g>
        </svg>

        <div v-if="hoveredPoint" class="indexed-tooltip" data-testid="trend-indexed-tooltip">
          <strong>{{ hoveredDate }}</strong>
          <p v-for="series in indexedResult.series" :key="series.id" class="indexed-tooltip-row" :data-series="series.label">
            <span>{{ series.label }}</span>
            <strong>
              {{ tooltipValue(series, hoveredDate) }}
            </strong>
          </p>
        </div>
      </div>
      <p v-else class="indexed-status">当前筛选范围内没有可比较的数据。</p>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { indexTrendSeries, type IndexedTrendSeries, type IndexedTrendSeriesResult } from './calculations'

const props = withDefaults(defineProps<{
  series: IndexedTrendSeries[]
  title?: string
  enabled?: boolean
  showModeToggle?: boolean
  disabled?: boolean
  testId?: string
}>(), {
  title: '趋势',
  enabled: false,
  showModeToggle: true,
  disabled: false,
  testId: 'trend-indexed-chart'
})

const emit = defineEmits<{ 'update:enabled': [enabled: boolean] }>()
const baselineDate = ref('')
const hoveredDate = ref<string | null>(null)
const indexedResult = computed(() => indexTrendSeries(props.series, baselineDate.value || undefined))
const selectedBaselineDate = computed({
  get: () => indexedResult.value.baselineDate,
  set: (value: string) => { baselineDate.value = value }
})
const dates = computed(() => indexedResult.value.dates)
const unavailableSeries = computed(() => indexedResult.value.series.filter(series => series.unavailableReason))
const unavailableSummary = computed(() => unavailableSeries.value.length
  ? unavailableSeries.value.map(series => `${series.label}：${series.unavailableReason}`).join('；')
  : '所有可用序列均以 100 为基准。')
const plottedValues = computed(() => indexedResult.value.series.flatMap(series =>
  series.points.flatMap(point => point.value === null ? [] : [point.value])
))
const yBounds = computed(() => {
  const values = [...plottedValues.value, 100]
  const low = Math.min(...values)
  const high = Math.max(...values)
  const span = high - low || 20
  return { min: low - span * 0.12, max: high + span * 0.12 }
})
const yForValue = (value: number) => 20 + (1 - (value - yBounds.value.min) / (yBounds.value.max - yBounds.value.min)) * 190
const baselineY = computed(() => yForValue(100))
const yTicks = computed(() => [yBounds.value.max, (yBounds.value.max + yBounds.value.min) / 2, yBounds.value.min]
  .map(value => ({ value, y: yForValue(value) })))
const xForDate = (date: string) => {
  const index = dates.value.indexOf(date)
  return dates.value.length < 2 ? 354 : 56 + (index / (dates.value.length - 1)) * 596
}
const visibleAxisDates = computed(() => dates.value.length <= 6
  ? dates.value
  : [...new Set([dates.value[0]!, dates.value[Math.floor((dates.value.length - 1) / 2)]!, dates.value.at(-1)!])])

watch(dates, nextDates => {
  if (baselineDate.value && !nextDates.includes(baselineDate.value)) baselineDate.value = ''
})
watch(() => props.series, () => { hoveredDate.value = null }, { deep: true })

function seriesPath(seriesIndex: number): string {
  const series = indexedResult.value.series[seriesIndex]
  if (!series) return ''
  let open = false
  return series.points.flatMap(point => {
    if (point.value === null) {
      open = false
      return []
    }
    const command = `${open ? 'L' : 'M'}${xForDate(point.date)},${yForValue(point.value)}`
    open = true
    return [command]
  }).join(' ')
}

function pointForDate(series: IndexedTrendSeriesResult, date: string) {
  return series.points.find(point => point.date === date)
}

function tooltipValue(series: IndexedTrendSeriesResult, date: string | null): string {
  if (series.unavailableReason) return series.unavailableReason
  if (!date) return '暂无数据'
  const point = pointForDate(series, date)
  if (!point) return '暂无数据'
  return `原值 ${formatOriginal(point.originalValue, series.unit)} · 相对值 ${formatIndex(point.value)}`
}

const hoveredPoint = computed(() => hoveredDate.value
  ? indexedResult.value.series.some(series => pointForDate(series, hoveredDate.value!))
  : false)

function formatIndex(value: number | null): string {
  return value === null ? '不可比较' : `${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)}`
}

function formatOriginal(value: number | null, unit: string): string {
  if (value === null) return '缺失'
  const formatted = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
  return unit ? `${formatted} ${unit}` : formatted
}

function pointTooltip(label: string, date: string, indexedValue: number | null, originalValue: number | null, unit: string): string {
  return `${label} · ${date} · 原值 ${formatOriginal(originalValue, unit)} · 相对值 ${formatIndex(indexedValue)}`
}
</script>

<style scoped>
.indexed-trend-panel { min-width: 0; padding: 5px 14px 10px; }
.indexed-trend-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; }
.indexed-mode-button, .indexed-baseline-field select { border: 1px solid var(--border-panel); border-radius: 6px; padding: 5px 8px; color: var(--text-secondary); background: var(--bg-panel-elevated); font: inherit; font-size: 10px; }
.indexed-mode-button { cursor: pointer; }
.indexed-mode-button:disabled, .indexed-baseline-field select:disabled { opacity: .55; cursor: not-allowed; }
.indexed-baseline-field { display: flex; align-items: center; gap: 5px; color: var(--text-muted); font-size: 10px; }
.indexed-mode-hint, .indexed-status { color: var(--text-muted); font-size: 10px; }
.indexed-status { margin: 5px 0; }
.indexed-trend-chart { min-width: 0; margin-top: 5px; }
.indexed-trend-chart svg { display: block; width: 100%; height: auto; }
.indexed-trend-legend { display: flex; flex-wrap: wrap; gap: 12px; padding: 2px 0 4px; color: var(--text-secondary); font-size: 10px; }
.indexed-legend-item { display: inline-flex; align-items: center; gap: 5px; }
.indexed-legend-item i { width: 8px; height: 8px; border-radius: 50%; background: var(--indexed-series-color); }
.indexed-series-color-0 { --indexed-series-color: var(--accent-primary); }
.indexed-series-color-1 { --indexed-series-color: var(--accent-secondary); }
.indexed-series-color-2 { --indexed-series-color: var(--accent-warning); }
.indexed-series-color-3 { --indexed-series-color: #38bdf8; }
.indexed-grid-line { stroke: var(--grid-line); stroke-width: 1; }
.indexed-baseline-line { stroke: var(--accent-warning); stroke-width: 1.4; stroke-dasharray: 4 4; }
.indexed-baseline-label { fill: var(--accent-warning); font-size: 9px; }
.indexed-axis-label { fill: var(--text-muted); font-size: 9px; }
.indexed-line { stroke: var(--indexed-series-color); stroke-width: 2.5; stroke-linejoin: round; stroke-linecap: round; }
.indexed-point { fill: var(--indexed-series-color); stroke: var(--bg-panel); stroke-width: 1.5; cursor: pointer; }
.indexed-point:focus { outline: none; stroke: var(--accent-warning); stroke-width: 3; }
.indexed-tooltip { width: fit-content; min-width: 190px; max-width: 100%; border: 1px solid var(--border-panel); border-radius: 7px; padding: 7px 9px; color: var(--text-secondary); background: var(--bg-panel-elevated); font-size: 10px; }
.indexed-tooltip > strong { display: block; color: var(--text-primary); margin-bottom: 4px; }
.indexed-tooltip-row { display: flex; justify-content: space-between; gap: 12px; margin: 3px 0; }
.indexed-tooltip-row strong { text-align: right; color: var(--text-primary); }
@media (max-width: 600px) { .indexed-trend-panel { padding-inline: 10px; } }
</style>
