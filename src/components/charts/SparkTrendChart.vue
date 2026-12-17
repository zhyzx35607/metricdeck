<template>
  <section class="deck-panel trend-panel" :class="`metric-alert-${alertState}`" data-testid="spark-trend-chart">
    <header class="panel-header">
      <div>
        <h3 class="panel-title">{{ config.title }}</h3>
        <p class="panel-subtitle">{{ config.subtitle }}</p>
      </div>
      <div class="trend-legend-bar">
        <span v-if="!indexedEnabled" class="legend-chip">
          <i class="dot primary-dot" />
          {{ config.primaryLabel }} ({{ config.primaryUnit }})
        </span>
        <span v-if="!indexedEnabled && !singleSeries" class="legend-chip">
          <i class="dot secondary-dot" />
          {{ config.secondaryLabel }} ({{ config.secondaryUnit }})
        </span>
        <span v-if="!indexedEnabled && !singleSeries" class="legend-chip threshold-chip">
          阈值 {{ config.warningThreshold }} {{ config.primaryUnit }}
        </span>
        <button type="button" class="event-manager-button" data-testid="trend-manage-events" @click="emit('manage-events')">业务事件</button>
        <button v-if="focusedMetricId" type="button" class="event-manager-button" data-testid="trend-reset-focus" @click="emit('clear-focus')">返回趋势总览</button>
        <button type="button" class="event-manager-button" data-testid="trend-image-download" data-snapshot-exclude :disabled="indexedEnabled || !config.points.length || downloading" @click="downloadImage">
          {{ downloading ? '正在生成图片' : '下载图片' }}
        </button>
      </div>
    </header>
    <p v-if="downloadError" class="image-download-error" role="alert" data-snapshot-exclude>{{ downloadError }}</p>

    <IndexedTrendChart
      v-model:enabled="indexedEnabled"
      :series="indexedSeries"
      :title="config.title"
      :disabled="singleSeries"
    />

    <p v-if="!indexedEnabled && !goalEditable" class="trend-goal-scope-note">目标线在趋势总览中设置。</p>
    <form v-if="!indexedEnabled && goalEditable" class="trend-goal-settings" data-testid="trend-goal-settings" @submit.prevent="saveGoal">
      <label class="goal-field">
        <span>标线名称</span>
        <input v-model="goalNameInput" type="text" maxlength="40" data-testid="trend-goal-name" aria-label="目标标线名称" placeholder="目标线" />
      </label>
      <label class="goal-field">
        <span>目标值</span>
        <input
          v-model="goalValueInput"
          type="number"
          step="any"
          data-testid="trend-goal-value"
          aria-label="趋势图目标值"
          placeholder="输入目标值"
        />
      </label>
      <label class="goal-field">
        <span>指标</span>
        <select v-model="goalSeriesInput" data-testid="trend-goal-series" aria-label="目标指标">
          <option value="primary">{{ config.primaryLabel }}</option>
          <option value="secondary" :disabled="singleSeries">{{ config.secondaryLabel || '次轴指标' }}</option>
        </select>
      </label>
      <label class="goal-field">
        <span>达标方向</span>
        <select v-model="goalDirectionInput" data-testid="trend-goal-direction" aria-label="达标方向">
          <option value="higher">越高越好</option>
          <option value="lower">越低越好</option>
        </select>
      </label>
      <button type="submit" class="goal-save-button" data-testid="trend-goal-save" :disabled="!goalInputValid">保存目标</button>
      <button v-if="config.goalLine" type="button" class="goal-clear-button" data-testid="trend-goal-clear" @click="emit('save-goal', null)">清除</button>
      <p v-if="goalSummary" class="trend-goal-status" data-testid="trend-goal-status" :data-status="goalSummary.status">
        <strong>{{ goalSummary.label }}</strong>
        <span>最新有效值 {{ goalSummary.current }} {{ goalSummary.unit }} · {{ goalSummary.gap }}</span>
      </p>
      <p v-else-if="config.goalLine" class="trend-goal-status is-unavailable" data-testid="trend-goal-status" data-status="unavailable">
        <strong>暂无可用数据</strong>
        <span>{{ activeGoalName }} {{ formattedGoalValue }} {{ activeGoalUnit }} · 暂不计算差额</span>
      </p>
      <p v-if="config.goalLine?.value === 0" class="trend-goal-zero-note" data-testid="trend-goal-zero-note">目标为 0，按差额判断达标，不计算完成百分比。</p>
    </form>

    <div class="metric-alert-band" :class="`state-${alertState}`" data-testid="metric-alert-chart-region" :data-state="alertState">
      <strong>{{ statusLabel(alertState) }}</strong><span>{{ alertReason }}</span>
    </div>
    <div v-if="visibleAnnotations.length" class="chart-annotations" aria-label="图表注释">
      <span v-for="annotation in visibleAnnotations" :key="annotation.id" class="annotation-tag" :style="{ '--annotation-color': annotation.color }" :title="`${annotation.timestamp} · ${annotation.author} · ${annotation.text}`">
        <i />{{ annotationTime(annotation.timestamp) }} · {{ annotation.author }}: {{ annotation.text }}
      </span>
    </div>

    <div v-if="!indexedEnabled" class="trend-canvas-wrap" @mouseleave="activeIndex = null">
      <svg
        ref="chartSvg"
        :viewBox="`0 0 ${svgWidth} ${svgHeight}`"
        class="trend-svg"
        role="img"
        :aria-label="config.title"
      >
        <defs>
          <linearGradient id="trend-primary-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent-primary)" stop-opacity="0.34" />
            <stop offset="100%" stop-color="var(--accent-primary)" stop-opacity="0.01" />
          </linearGradient>
        </defs>

        <!-- Horizontal Y-axis gridlines -->
        <g v-for="(tick, idx) in yGridTicks" :key="idx">
          <line
            :x1="padding.left"
            :x2="svgWidth - padding.right"
            :y1="tick.y"
            :y2="tick.y"
            class="axis-grid-line"
          />
          <text :x="padding.left - 8" :y="tick.y + 4" text-anchor="end" class="axis-label">
            {{ tick.primaryLabel }}
          </text>
          <text v-if="!singleSeries" :x="svgWidth - padding.right + 8" :y="tick.y + 4" text-anchor="start" class="axis-label secondary-axis">
            {{ tick.secondaryLabel }}
          </text>
        </g>

        <!-- Warning threshold line -->
        <g v-if="geometry.warningY !== null" data-testid="trend-threshold-line">
          <line
            :x1="padding.left"
            :x2="svgWidth - padding.right"
            :y1="geometry.warningY"
            :y2="geometry.warningY"
            class="warning-line"
          />
          <text
            :x="svgWidth - padding.right - 6"
            :y="geometry.warningY - 5"
            text-anchor="end"
            class="warning-tag"
          >
            警戒 {{ config.warningThreshold }} {{ config.primaryUnit }}
          </text>
        </g>

        <!-- Area + Smooth Dual Series -->
        <path v-if="geometry.primaryAreaPath" :d="geometry.primaryAreaPath" fill="url(#trend-primary-fill)" />
        <path
          v-if="geometry.primaryLinePath"
          :d="geometry.primaryLinePath"
          fill="none"
          stroke="var(--accent-primary)"
          stroke-width="2.6"
          stroke-linecap="round"
          data-testid="trend-primary-path"
        />
        <path
          v-if="!singleSeries && geometry.secondaryLinePath"
          :d="geometry.secondaryLinePath"
          fill="none"
          stroke="var(--accent-secondary)"
          stroke-width="2.2"
          stroke-dasharray="5 4"
          stroke-linecap="round"
          data-testid="trend-secondary-path"
        />

        <g v-if="config.goalLine && geometry.goalY !== null" data-testid="trend-goal-line" :data-target-value="config.goalLine.value">
          <line
            :x1="padding.left"
            :x2="svgWidth - padding.right"
            :y1="geometry.goalY"
            :y2="geometry.goalY"
            class="goal-line"
          />
          <text
            :x="svgWidth - padding.right - 6"
            :y="geometry.goalY - 5"
            text-anchor="end"
            class="goal-tag"
          >
            {{ activeGoalName }} {{ formattedGoalValue }} {{ activeGoalUnit }}
          </text>
        </g>

        <!-- X-axis timestamps & interactive points -->
        <g v-for="coord in geometry.coordinates" :key="coord.timestamp">
          <text
            :x="coord.x"
            :y="svgHeight - 8"
            text-anchor="middle"
            class="axis-label"
          >
            {{ coord.timestamp }}
          </text>

          <circle
            :cx="coord.x"
            :cy="coord.primaryY"
            :r="activePointIndex === coord.index ? 5 : 3.2"
            :class="{ 'is-breach': !singleSeries && coord.primaryValue >= config.warningThreshold }"
            class="point-primary"
          />
          <circle
            v-if="!singleSeries"
            :cx="coord.x"
            :cy="coord.secondaryY"
            :r="activePointIndex === coord.index ? 4.5 : 2.8"
            class="point-secondary"
          />

          <!-- Invisible hit column for smooth crosshair hover -->
          <rect
            :x="coord.x - hitColumnWidth / 2"
            :y="padding.top"
            :width="hitColumnWidth"
            :height="svgHeight - padding.top - padding.bottom"
            fill="transparent"
            class="hit-column"
            data-testid="trend-hit-column"
            @mouseenter="activeIndex = coord.index"
          />

          <circle
            :cx="coord.x"
            :cy="coord.primaryY"
            r="10"
            fill="transparent"
            class="trend-drilldown-trigger"
            role="button"
            tabindex="0"
            :aria-label="pointDrilldownLabel(coord.index)"
            :data-testid="`trend-drilldown-point-${coord.index}`"
            @focus="activeIndex = coord.index"
            @click.stop="openDrilldown(coord.index)"
            @keydown.enter.prevent="openDrilldown(coord.index)"
            @keydown.space.prevent="openDrilldown(coord.index)"
            @blur="clearDrilldownFocus(coord.index)"
          />

          <g
            v-for="marker in thresholdMarkers[coord.index]"
            :key="marker.metricId"
            :data-testid="`threshold-trigger-${marker.metricId}-${coord.index}`"
            :aria-label="marker.description"
            role="button"
            tabindex="0"
            class="threshold-trigger"
            :class="{ 'is-focused': marker.metricId === focusedMetricId && focusedPointIndex === coord.index }"
            @click.stop="activeIndex = coord.index"
            @keydown.enter.prevent="activeIndex = coord.index"
            @keydown.space.prevent="activeIndex = coord.index"
          >
            <title>{{ marker.description }}</title>
            <circle :cx="coord.x" :cy="marker.y" r="7" class="threshold-trigger-ring" />
            <circle :cx="coord.x" :cy="marker.y" r="3" class="threshold-trigger-center" />
          </g>
        </g>

        <g v-for="marker in annotationMarkers" :key="marker.annotation.id" data-testid="chart-annotation-marker">
          <title>{{ marker.annotation.timestamp }} · {{ marker.annotation.author }} · {{ marker.annotation.text }}</title>
          <line :x1="marker.x" :x2="marker.x" :y1="padding.top" :y2="svgHeight - padding.bottom" :stroke="marker.annotation.color" stroke-width="1.5" stroke-dasharray="3 4" opacity=".8" />
          <path :d="`M ${marker.x - 5} ${padding.top + 2} L ${marker.x + 5} ${padding.top + 2} L ${marker.x} ${padding.top + 10} Z`" :fill="marker.annotation.color" />
        </g>

        <BusinessEventOverlay
          v-if="calendarEventPoints.length"
          :events="events"
          :hidden="eventsHidden"
          :metric-ids="metricIds"
          :points="calendarEventPoints"
          :left="padding.left"
          :right="svgWidth - padding.right"
          :top="padding.top"
          :bottom="svgHeight - padding.bottom"
          @select="emit('event-select', $event)"
        />

        <!-- Crosshair vertical guide -->
        <line
          v-if="activeCoord"
          :x1="activeCoord.x"
          :x2="activeCoord.x"
          :y1="padding.top"
          :y2="svgHeight - padding.bottom"
          class="crosshair-line"
          data-testid="trend-crosshair"
        />
      </svg>

      <!-- Floating crosshair tooltip -->
      <div
        v-if="activeCoord"
        class="trend-tooltip"
        :style="tooltipStyle"
        data-testid="trend-tooltip"
      >
        <div class="tt-time">{{ activeCoord.timestamp }}</div>
        <div class="tt-row">
          <span>{{ config.primaryLabel }}:</span>
          <strong :class="{ 'breach-text': (!singleSeries && activeCoord.primaryValue >= config.warningThreshold) || activeThresholdMarkers.some(marker => marker.series === 'primary') }">
            {{ activeCoord.primaryValue }} {{ config.primaryUnit }}
          </strong>
        </div>
        <div v-if="!singleSeries" class="tt-row">
          <span>{{ config.secondaryLabel }}:</span>
          <strong :class="{ 'breach-text': activeThresholdMarkers.some(marker => marker.series === 'secondary') }">
            {{ activeCoord.secondaryValue }} {{ config.secondaryUnit }}
          </strong>
        </div>
        <p v-for="marker in activeThresholdMarkers" :key="marker.metricId" class="threshold-trigger-reason">
          {{ marker.description }}
        </p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { TrendPoint, TrendSeriesConfig } from '../../types/dashboard'
import { calculateGoalLineProgress, formatGoalLineValue, type TrendGoalConfig, type TrendGoalDirection, type TrendGoalSeries } from '../../features/chart-goal-lines/goalLines'
import type { MetricAnnotation } from '../../features/metric-alerts/annotations'
import { evaluateMetricThreshold, type MetricAlertStatus, type MetricThresholdRule } from '../../features/metric-alerts/thresholds'
import type { BusinessEvent } from '../../features/business-event-annotations/events'
import BusinessEventOverlay from '../../features/chart-annotations/BusinessEventOverlay.vue'
import IndexedTrendChart from '../../features/indexed-trends/IndexedTrendChart.vue'
import type { IndexedTrendSeries } from '../../features/indexed-trends/calculations'
import { downloadChartImage } from '../../features/chart-image-export/exportSvgChart'
import { computeDualAxisTrend } from '../../utils/geometry'

const props = withDefaults(defineProps<{
  config: TrendSeriesConfig
  alertState?: MetricAlertStatus
  alertReason?: string
  annotations?: MetricAnnotation[]
  events?: BusinessEvent[]
  eventsHidden?: boolean
  metricIds?: string[]
  thresholdRules?: MetricThresholdRule[]
  focusedMetricId?: string
  singleSeries?: boolean
  goalEditable?: boolean
  imageTimeRange?: string
  imageFilters?: string[]
}>(), {
  alertState: 'healthy',
  alertReason: '当前没有超过阈值的指标。',
  annotations: () => [],
  events: () => [],
  eventsHidden: false,
  metricIds: () => [],
  thresholdRules: () => [],
  focusedMetricId: '',
  singleSeries: false,
  goalEditable: true,
  imageTimeRange: '',
  imageFilters: () => []
})

const emit = defineEmits<{
  'event-select': [event: BusinessEvent]
  'manage-events': []
  'clear-focus': []
  'save-goal': [goal: TrendGoalConfig | null]
  drilldown: [point: TrendPoint]
}>()

const svgWidth = 680
const svgHeight = 228
const padding = { top: 18, right: 52, bottom: 28, left: 52 }

const chartSvg = ref<SVGSVGElement | null>(null)
const indexedEnabled = ref(false)
const indexedSeries = computed<IndexedTrendSeries[]>(() => {
  const primary: IndexedTrendSeries = {
    id: props.metricIds[0] ?? 'primary',
    label: props.config.primaryLabel,
    unit: props.config.primaryUnit,
    observations: props.config.points.map(point => ({ date: point.timestamp, value: point.primary }))
  }
  if (props.singleSeries) return [primary]
  return [primary, {
    id: props.metricIds[1] ?? 'secondary',
    label: props.config.secondaryLabel,
    unit: props.config.secondaryUnit,
    observations: props.config.points.map(point => ({ date: point.timestamp, value: point.secondary }))
  }]
})
const downloading = ref(false)
const downloadError = ref('')
async function downloadImage(): Promise<void> {
  const chart = chartSvg.value
  const first = props.config.points[0]?.timestamp
  const last = props.config.points.at(-1)?.timestamp
  if (!chart || !first || !last) return

  const filters = [
    ...props.imageFilters,
    `主轴：${props.config.primaryLabel}（${props.config.primaryUnit}）`,
    ...(!props.singleSeries ? [`次轴：${props.config.secondaryLabel}（${props.config.secondaryUnit}）`] : [])
  ]
  downloading.value = true
  downloadError.value = ''
  try {
    await downloadChartImage(chart, {
      title: props.config.title,
      timeRange: props.imageTimeRange || (first === last ? first : `${first} 至 ${last}`),
      filters
    })
  } catch (error) {
    downloadError.value = error instanceof Error ? error.message : '图表图片下载失败'
  } finally {
    downloading.value = false
  }
}

const activeIndex = ref<number | null>(null)
function openDrilldown(index: number): void {
  const point = props.config.points[index]
  if (!point) return
  activeIndex.value = index
  emit('drilldown', point)
}

function clearDrilldownFocus(index: number): void {
  if (activeIndex.value === index) activeIndex.value = null
}

function pointDrilldownLabel(index: number): string {
  const point = props.config.points[index]
  if (!point) return '查看趋势明细'
  const secondary = props.singleSeries
    ? ''
    : `，${props.config.secondaryLabel} ${point.secondary} ${props.config.secondaryUnit}`
  return `查看 ${point.timestamp} 趋势明细，${props.config.primaryLabel} ${point.primary} ${props.config.primaryUnit}${secondary}`
}

const goalValueInput = ref('')
const goalNameInput = ref('目标线')
const goalSeriesInput = ref<TrendGoalSeries>('primary')
const goalDirectionInput = ref<TrendGoalDirection>('higher')
watch(() => props.config.goalLine, goal => {
  goalValueInput.value = goal ? String(goal.value) : ''
  goalNameInput.value = goal?.name?.trim() || '目标线'
  goalSeriesInput.value = goal?.series ?? 'primary'
  goalDirectionInput.value = goal?.direction ?? 'higher'
}, { immediate: true })

const goalInputValid = computed(() => {
  const input = String(goalValueInput.value).trim()
  return input !== '' && Number.isFinite(Number(input))
})
const selectedGoalValue = computed(() => {
  const input = String(goalValueInput.value).trim()
  if (input === '') return null
  const parsed = Number(input)
  return Number.isFinite(parsed) ? parsed : null
})
const activeGoalUnit = computed(() => props.config.goalLine?.series === 'secondary' ? props.config.secondaryUnit : props.config.primaryUnit)
const activeGoalName = computed(() => props.config.goalLine?.name?.trim() || '目标线')
const formattedGoalValue = computed(() => props.config.goalLine ? formatGoalLineValue(props.config.goalLine.value) : '')
const goalSummary = computed(() => {
  const goal = props.config.goalLine
  if (!goal) return null
  const unit = goal.series === 'secondary' ? props.config.secondaryUnit : props.config.primaryUnit
  const values = props.config.points.map(point => point[goal.series])
  const progress = calculateGoalLineProgress(goal.value, values, goal.direction)
  if (progress.current === null || progress.gap === null || progress.status === null) return null

  const amount = formatGoalLineValue(Math.abs(progress.gap))
  let gap: string
  if (progress.status === 'at') gap = '与目标持平'
  else if (goal.direction === 'higher') gap = progress.status === 'met' ? `超过目标 ${amount} ${unit}` : `距离目标还差 ${amount} ${unit}`
  else gap = progress.status === 'met' ? `低于目标 ${amount} ${unit}` : `比目标高 ${amount} ${unit}`

  return {
    status: progress.status,
    label: progress.status === 'missed' ? '未达标' : progress.status === 'at' ? '正好达到目标' : '达标',
    current: formatGoalLineValue(progress.current),
    unit,
    gap
  }
})

function saveGoal(): void {
  const value = selectedGoalValue.value
  if (value === null) return
  emit('save-goal', { value, series: goalSeriesInput.value, direction: goalDirectionInput.value, name: goalNameInput.value.trim() || '目标线' })
}

watch(() => [props.config, props.focusedMetricId], () => { activeIndex.value = null })
function statusLabel(status: MetricAlertStatus): string {
  return ({ healthy: '正常', warning: '警告', critical: '严重' })[status]
}

const visibleAnnotations = computed(() => props.annotations.filter(annotation => !annotation.chartId || annotation.chartId === 'trend').slice(-3))

function annotationMinute(timestamp: string): number {
  const date = new Date(timestamp)
  if (Number.isFinite(date.getTime())) return date.getUTCHours() * 60 + date.getUTCMinutes()
  const match = timestamp.match(/(?:^|T)(\d{2}):(\d{2})/)
  return match ? Number(match[1]) * 60 + Number(match[2]) : 0
}

function annotationTime(timestamp: string): string {
  const date = new Date(timestamp)
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(11, 16) : timestamp
}

const geometry = computed(() =>
  computeDualAxisTrend(props.config.points, {
    width: svgWidth,
    height: svgHeight,
    padding,
    warningThreshold: props.singleSeries ? undefined : props.config.warningThreshold,
    goalValue: props.config.goalLine?.value,
    goalSeries: props.config.goalLine?.series
  })
)

function displayThresholdValue(value: number, unit: string): string {
  const formatted = value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
  return unit === '%' ? `${formatted}${unit}` : `${formatted}${unit ? ` ${unit}` : ''}`
}

const thresholdMarkers = computed(() => {
  const rules = props.metricIds.map(metricId => props.thresholdRules.find(rule =>
    rule.metricId === metricId && rule.type === 'numeric'
  ))

  return geometry.value.coordinates.map(coord => [
    {
      series: 'primary',
      metricId: props.metricIds[0],
      label: props.config.primaryLabel,
      unit: props.config.primaryUnit,
      value: coord.primaryValue,
      y: coord.primaryY,
      rule: rules[0]
    },
    {
      series: 'secondary',
      metricId: props.metricIds[1],
      label: props.config.secondaryLabel,
      unit: props.config.secondaryUnit,
      value: coord.secondaryValue,
      y: coord.secondaryY,
      rule: rules[1]
    }
  ].flatMap(series => {
    if (!series.metricId || !series.rule || !Number.isFinite(series.value)) return []
    const result = evaluateMetricThreshold(series.rule, series.value, { unit: series.unit })
    return result.status === 'healthy' ? [] : [{
      series: series.series,
      metricId: series.metricId,
      y: series.y,
      description: `${coord.timestamp} · ${series.label} · 实际值 ${displayThresholdValue(series.value, series.unit)} · ${result.reason}`
    }]
  }))
})

const focusedPointIndex = computed(() => {
  if (!props.focusedMetricId) return null
  const matchingPoints = thresholdMarkers.value.map(markers => markers.some(marker => marker.metricId === props.focusedMetricId))
  const lastIndex = matchingPoints.lastIndexOf(true)
  return lastIndex >= 0 ? lastIndex : null
})

const activePointIndex = computed(() => activeIndex.value ?? focusedPointIndex.value)
const activeThresholdMarkers = computed(() => activePointIndex.value === null ? [] : thresholdMarkers.value[activePointIndex.value] ?? [])

const calendarEventPoints = computed(() => geometry.value.coordinates.flatMap(coord => {
  const date = coord.timestamp.match(/^\d{4}-\d{2}-\d{2}/)?.[0]
  return date ? [{ date, x: coord.x }] : []
}))

const annotationMarkers = computed(() => {
  const coords = geometry.value.coordinates
  if (!coords.length) return []
  const pointTimes = coords.map(coord => annotationMinute(coord.timestamp))
  const first = Math.min(...pointTimes), last = Math.max(...pointTimes)
  const width = svgWidth - padding.left - padding.right
  return visibleAnnotations.value.map(annotation => {
    const ratio = last === first ? .5 : Math.min(1, Math.max(0, (annotationMinute(annotation.timestamp) - first) / (last - first)))
    return { annotation, x: padding.left + width * ratio }
  })
})

const hitColumnWidth = computed(() => {
  const count = Math.max(1, geometry.value.coordinates.length)
  return (svgWidth - padding.left - padding.right) / count
})

const yGridTicks = computed(() => {
  const steps = 4
  const plotH = svgHeight - padding.top - padding.bottom
  const pBounds = geometry.value.primaryBounds
  const sBounds = geometry.value.secondaryBounds

  return Array.from({ length: steps + 1 }, (_, i) => {
    const ratio = i / steps
    const y = Number((padding.top + plotH * ratio).toFixed(1))
    const pVal = pBounds.max - (pBounds.max - pBounds.min) * ratio
    const sVal = sBounds.max - (sBounds.max - sBounds.min) * ratio
    return {
      y,
      primaryLabel: pVal >= 100 ? Math.round(pVal).toString() : pVal.toFixed(1),
      secondaryLabel: sVal >= 100 ? Math.round(sVal).toString() : sVal.toFixed(0)
    }
  })
})

const activeCoord = computed(() => {
  if (activePointIndex.value === null) return null
  return geometry.value.coordinates[activePointIndex.value] ?? null
})

const tooltipStyle = computed(() => {
  if (!activeCoord.value) return {}
  const ratioX = activeCoord.value.x / svgWidth
  const leftPercent = Math.min(78, Math.max(8, ratioX * 100))
  return {
    left: `${leftPercent}%`,
    top: '14px'
  }
})
</script>

<style scoped>
.trend-panel {
  height: 100%;
  overflow-y: auto;
}

.trend-panel > * {
  flex-shrink: 0;
}

.trend-panel.metric-alert-warning { border-color: var(--accent-warning); }
.trend-panel.metric-alert-critical { border-color: var(--accent-danger); }
.metric-alert-band { display:flex; align-items:center; gap:8px; padding:5px 14px; border-bottom:1px solid var(--grid-line); font-size:10px; color:var(--text-secondary); }
.metric-alert-band strong { letter-spacing:.08em; font-size:9px; }
.metric-alert-band.state-healthy strong { color:var(--accent-success); }
.metric-alert-band.state-warning { background:color-mix(in srgb, var(--accent-warning) 9%, transparent); }
.metric-alert-band.state-warning strong { color:var(--accent-warning); }
.metric-alert-band.state-critical { background:color-mix(in srgb, var(--accent-danger) 11%, transparent); }
.metric-alert-band.state-critical strong { color:var(--accent-danger); }
.metric-alert-band span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.chart-annotations { display:flex; gap:6px; padding:5px 14px 0; overflow:hidden; }
.annotation-tag { display:inline-flex; align-items:center; gap:5px; flex:none; max-width:46%; overflow:hidden; color:var(--text-secondary); font-size:9px; white-space:nowrap; text-overflow:ellipsis; }
.annotation-tag i { width:6px; height:6px; border-radius:50%; background:var(--annotation-color); flex:none; }

.trend-legend-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.event-manager-button {
  border: 1px solid var(--border-panel);
  border-radius: 6px;
  padding: 4px 8px;
  color: var(--text-secondary);
  background: var(--bg-panel-elevated);
  font: inherit;
  font-size: 11px;
  cursor: pointer;
}

.event-manager-button:disabled { opacity: .5; cursor: not-allowed; }
.image-download-error { margin: 4px 14px; color: var(--accent-danger); font-size: 11px; }

.trend-goal-settings {
  display: flex;
  align-items: end;
  gap: 8px;
  flex-wrap: wrap;
  padding: 7px 14px;
  border-bottom: 1px solid var(--grid-line);
  background: color-mix(in srgb, var(--bg-panel-elevated) 52%, transparent);
}

.goal-field { display: grid; gap: 3px; color: var(--text-muted); font-size: 9px; }
.goal-field input, .goal-field select {
  min-width: 98px;
  max-width: 160px;
  border: 1px solid var(--border-panel);
  border-radius: 5px;
  padding: 4px 6px;
  color: var(--text-primary);
  background: var(--bg-panel-elevated);
  font: inherit;
  font-size: 10px;
}
.goal-field input { width: 108px; }
.goal-save-button, .goal-clear-button {
  border: 1px solid var(--border-panel);
  border-radius: 5px;
  padding: 5px 8px;
  color: var(--text-secondary);
  background: var(--bg-panel-elevated);
  font: inherit;
  font-size: 10px;
  cursor: pointer;
}
.goal-save-button { color: var(--accent-primary); }
.goal-save-button:disabled { opacity: .45; cursor: not-allowed; }
.trend-goal-status {
  display: flex;
  align-items: baseline;
  gap: 7px;
  flex-wrap: wrap;
  margin: 0 0 0 auto;
  color: var(--text-secondary);
  font-size: 10px;
}
.trend-goal-status strong { color: var(--accent-success); }
.trend-goal-status[data-status="missed"] strong { color: var(--accent-danger); }
.trend-goal-status[data-status="at"] strong { color: var(--accent-primary); }
.trend-goal-status.is-unavailable strong { color: var(--text-muted); }
.trend-goal-zero-note { flex-basis: 100%; margin: 0; color: var(--text-muted); font-size: 10px; }
.trend-goal-scope-note { margin: 0; color: var(--text-muted); font-size: 11px; }

.legend-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}

.threshold-chip {
  color: var(--accent-danger);
  padding: 2px 7px;
  border-radius: 6px;
  background: rgba(251, 113, 133, 0.12);
  border: 1px solid rgba(251, 113, 133, 0.28);
}

.dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.primary-dot {
  background: var(--accent-primary);
}

.secondary-dot {
  background: var(--accent-secondary);
}

.trend-canvas-wrap {
  position: relative;
  flex: 1;
  padding: 6px 12px 10px;
  display: flex;
  align-items: center;
  min-height: 180px;
}

.trend-svg {
  width: 100%;
  height: 100%;
  max-height: 235px;
  overflow: visible;
}

.axis-grid-line {
  stroke: var(--grid-line);
  stroke-width: 1;
}

.axis-label {
  fill: var(--text-muted);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.secondary-axis {
  fill: var(--accent-secondary);
}

.warning-line {
  stroke: var(--accent-danger);
  stroke-width: 1.4;
  stroke-dasharray: 6 4;
}

.warning-tag {
  fill: var(--accent-danger);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
}

.goal-line { stroke: var(--accent-success); stroke-width: 1.5; stroke-dasharray: 4 3; }
.goal-tag { fill: var(--accent-success); font-size: 10px; font-weight: 700; letter-spacing: 0.02em; }

.point-primary {
  fill: var(--bg-stage);
  stroke: var(--accent-primary);
  stroke-width: 2.2;
  transition: r 0.15s ease;
}

.point-primary.is-breach {
  stroke: var(--accent-danger);
  fill: var(--accent-danger);
}

.point-secondary {
  fill: var(--bg-stage);
  stroke: var(--accent-secondary);
  stroke-width: 2;
  transition: r 0.15s ease;
}

.threshold-trigger {
  cursor: pointer;
  pointer-events: all;
}

.threshold-trigger-ring {
  fill: var(--bg-stage);
  stroke: var(--accent-danger);
  stroke-width: 2;
}

.threshold-trigger-center {
  fill: var(--accent-danger);
}
.threshold-trigger.is-focused .threshold-trigger-ring { stroke-width: 3; r: 9px; }
.threshold-trigger:focus-visible .threshold-trigger-ring { stroke-width: 3; r: 9px; }

.threshold-trigger-reason {
  margin: 6px 0 0;
  max-width: 240px;
  color: var(--accent-danger);
  font-size: 11px;
  line-height: 1.5;
}

.hit-column {
  cursor: crosshair;
}

.trend-drilldown-trigger {
  cursor: pointer;
  pointer-events: all;
  stroke: transparent;
}

.trend-drilldown-trigger:focus-visible {
  fill: color-mix(in srgb, var(--accent-primary) 16%, transparent);
  stroke: var(--accent-primary);
  stroke-width: 2;
}

.crosshair-line {
  stroke: var(--text-secondary);
  stroke-width: 1;
  stroke-dasharray: 3 3;
  pointer-events: none;
}

.trend-tooltip {
  position: absolute;
  transform: translateX(-50%);
  background: var(--bg-panel-elevated);
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  padding: 8px 12px;
  min-width: 175px;
  box-shadow: var(--shadow-panel);
  pointer-events: none;
  z-index: 5;
}

.tt-time {
  font-size: 11px;
  font-weight: 700;
  color: var(--accent-primary);
  margin-bottom: 4px;
}

.tt-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 11.5px;
  color: var(--text-secondary);
  margin-top: 2px;
}

.breach-text {
  color: var(--accent-danger);
}
</style>
