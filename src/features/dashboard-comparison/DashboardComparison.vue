<template>
  <main class="dashboard-comparison" data-testid="dashboard-comparison">
    <header class="comparison-header">
      <div>
        <p class="comparison-eyebrow">MetricDeck · 仪表盘比较</p>
        <h1>指标趋势比较</h1>
        <p>选择两个仪表盘，在相同日期范围内查看共有指标。</p>
      </div>
      <button type="button" class="comparison-back" data-testid="comparison-close" @click="emit('close')">返回仪表盘</button>
    </header>

    <section class="comparison-toolbar" aria-label="比较设置">
      <label>
        <span>仪表盘一</span>
        <select v-model="firstId" data-testid="comparison-dashboard-one">
          <option v-for="dashboard in dashboards" :key="dashboard.id" :value="String(dashboard.id)">{{ dashboard.title }}</option>
        </select>
      </label>
      <span class="comparison-versus" aria-hidden="true">对比</span>
      <label>
        <span>仪表盘二</span>
        <select v-model="secondId" data-testid="comparison-dashboard-two">
          <option v-for="dashboard in dashboards" :key="dashboard.id" :value="String(dashboard.id)" :disabled="String(dashboard.id) === firstId">{{ dashboard.title }}</option>
        </select>
      </label>
      <div class="comparison-date-controls">
        <label>
          <span>日期范围</span>
          <select v-model="datePreset" data-testid="comparison-date-preset">
            <option value="all">全部日期</option>
            <option value="7">最近 7 天</option>
            <option value="30">最近 30 天</option>
            <option value="90">最近 90 天</option>
            <option value="custom">自定义</option>
          </select>
        </label>
        <label class="date-input-label">
          <span>开始日期</span>
          <input v-model="startDate" type="date" data-testid="comparison-date-start" @input="datePreset = 'custom'" />
        </label>
        <label class="date-input-label">
          <span>结束日期</span>
          <input v-model="endDate" type="date" data-testid="comparison-date-end" @input="datePreset = 'custom'" />
        </label>
      </div>
    </section>

    <p v-if="!firstDashboard || !secondDashboard" class="comparison-empty" role="status">
      至少需要两个可比较的仪表盘。
    </p>
    <template v-else>
      <div class="comparison-range-summary" data-testid="comparison-range-summary">
        当前范围：{{ startDate || '不限' }} 至 {{ endDate || '不限' }}
      </div>
      <section v-if="sharedMetrics.length" class="comparison-metrics" aria-label="共有指标趋势">
        <article v-for="metric in sharedMetrics" :key="metric.key" class="comparison-metric" :data-testid="`comparison-metric-${metric.key}`">
          <header class="comparison-metric-heading">
            <div>
              <h2>{{ metric.label }}</h2>
              <p>共有指标 · {{ metric.unit || '无单位' }}</p>
            </div>
            <span>{{ metric.points.length }} 个共同日期</span>
          </header>
          <div class="comparison-chart-grid">
            <section class="comparison-chart-card">
              <header>
                <h3>{{ firstDashboard.title }}</h3>
                <button type="button" @click="emit('navigate', firstDashboard.id)">返回此仪表盘</button>
              </header>
              <TrendLine :points="metric.points.map(point => ({ date: point.date, value: point.left }))" :min="metric.min" :max="metric.max" :label="`${firstDashboard.title} · ${metric.label}`" />
              <p class="comparison-chart-endpoint">{{ metric.points.at(-1)?.date ?? '无日期数据' }} · {{ formatValue(metric.points.at(-1)?.left, metric.unit) }}</p>
            </section>
            <section class="comparison-chart-card">
              <header>
                <h3>{{ secondDashboard.title }}</h3>
                <button type="button" @click="emit('navigate', secondDashboard.id)">返回此仪表盘</button>
              </header>
              <TrendLine :points="metric.points.map(point => ({ date: point.date, value: point.right }))" :min="metric.min" :max="metric.max" :label="`${secondDashboard.title} · ${metric.label}`" />
              <p class="comparison-chart-endpoint">{{ metric.points.at(-1)?.date ?? '无日期数据' }} · {{ formatValue(metric.points.at(-1)?.right, metric.unit) }}</p>
            </section>
          </div>
        </article>
      </section>
      <p v-else class="comparison-empty" role="status" data-testid="comparison-no-shared-metrics">
        这两个仪表盘在所选日期范围内没有相同名称、单位且带日期的指标观测记录。请更换仪表盘或扩大日期范围。
      </p>
    </template>
  </main>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, ref, watch } from 'vue'
import type { DashboardDataset } from '../../types/dashboard'

const props = defineProps<{ dashboards: DashboardDataset[]; initialFirstId?: string; initialSecondId?: string }>()
const emit = defineEmits<{ close: []; navigate: [dashboardId: string] }>()

const firstId = ref(props.initialFirstId ?? String(props.dashboards[0]?.id ?? ''))
const secondId = ref(props.initialSecondId ?? String(props.dashboards.find(item => String(item.id) !== firstId.value)?.id ?? ''))
const datePreset = ref('all')
const startDate = ref('')
const endDate = ref('')

const firstDashboard = computed(() => props.dashboards.find(item => String(item.id) === firstId.value))
const secondDashboard = computed(() => props.dashboards.find(item => String(item.id) === secondId.value))

watch(firstId, id => {
  if (secondId.value === id) secondId.value = String(props.dashboards.find(item => String(item.id) !== id)?.id ?? '')
})

watch(datePreset, preset => {
  if (preset === 'custom') return
  if (preset === 'all') {
    startDate.value = ''
    endDate.value = ''
    return
  }
  const end = new Date()
  const start = new Date(end)
  start.setUTCDate(start.getUTCDate() - Number(preset) + 1)
  startDate.value = start.toISOString().slice(0, 10)
  endDate.value = end.toISOString().slice(0, 10)
})

const sharedMetrics = computed(() => {
  if (!firstDashboard.value || !secondDashboard.value) return []
  const rightMetrics = new Map(secondDashboard.value.kpis.map(metric => [metricKey(metric.label, metric.unit), metric]))
  return firstDashboard.value.kpis.flatMap(leftMetric => {
    const key = metricKey(leftMetric.label, leftMetric.unit)
    const rightMetric = rightMetrics.get(key)
    if (!rightMetric) return []
    const leftPoints = new Map((leftMetric.observations ?? []).map(point => [point.date, point.value]))
    const rightPoints = new Map((rightMetric.observations ?? []).map(point => [point.date, point.value]))
    const points = [...leftPoints.keys()]
      .filter(date => rightPoints.has(date) && (!startDate.value || date >= startDate.value) && (!endDate.value || date <= endDate.value))
      .sort()
      .map(date => ({ date, left: leftPoints.get(date)!, right: rightPoints.get(date)! }))
    if (!points.length) return []
    const values = points.flatMap(point => [point.left, point.right])
    return [{ key, label: leftMetric.label, unit: leftMetric.unit, points, min: Math.min(...values), max: Math.max(...values) }]
  })
})

function metricKey(label: string, unit: string): string {
  return `${label.trim().toLocaleLowerCase()}::${unit.trim().toLocaleLowerCase()}`
}

function formatValue(value: number | undefined, unit: string): string {
  if (value === undefined) return '暂无数据'
  return `${value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })} ${unit}`.trim()
}

const TrendLine = defineComponent({
  props: {
    points: { type: Array as () => Array<{ date: string; value: number }>, required: true },
    min: { type: Number, required: true },
    max: { type: Number, required: true },
    label: { type: String, required: true }
  },
  setup(lineProps) {
    return () => {
      const width = 520
      const height = 138
      const pad = { x: 18, y: 12 }
      const dates = lineProps.points.map(point => point.date)
      const firstTime = dates.length ? new Date(`${dates[0]}T00:00:00Z`).getTime() : 0
      const lastTime = dates.length ? new Date(`${dates[dates.length - 1]}T00:00:00Z`).getTime() : 0
      const span = lastTime - firstTime
      const range = lineProps.max - lineProps.min || 1
      const polyline = lineProps.points.map((point, index) => {
        const time = new Date(`${point.date}T00:00:00Z`).getTime()
        const x = lineProps.points.length === 1 || span === 0 ? width / 2 : pad.x + (time - firstTime) / span * (width - pad.x * 2)
        const y = height - pad.y - (point.value - lineProps.min) / range * (height - pad.y * 2)
        return `${x},${y}`
      }).join(' ')
      return h('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': lineProps.label, class: 'comparison-trend-svg' }, [
        h('line', { x1: pad.x, y1: height / 2, x2: width - pad.x, y2: height / 2, class: 'comparison-grid-line' }),
        h('line', { x1: pad.x, y1: height - pad.y, x2: width - pad.x, y2: height - pad.y, class: 'comparison-grid-line' }),
        h('polyline', { points: polyline, class: 'comparison-trend-line' }),
        ...lineProps.points.map((point, index) => {
          const time = new Date(`${point.date}T00:00:00Z`).getTime()
          const x = lineProps.points.length === 1 || span === 0 ? width / 2 : pad.x + (time - firstTime) / span * (width - pad.x * 2)
          const y = height - pad.y - (point.value - lineProps.min) / range * (height - pad.y * 2)
          return h('circle', { key: `${point.date}-${index}`, cx: x, cy: y, r: 3.5, class: 'comparison-trend-point' })
        }),
        h('text', { x: pad.x, y: height - 1, class: 'comparison-axis-label' }, dates[0] ?? ''),
        h('text', { x: width - pad.x, y: height - 1, 'text-anchor': 'end', class: 'comparison-axis-label' }, dates.at(-1) ?? '')
      ])
    }
  }
})
</script>

<style scoped>
.dashboard-comparison { min-height: 100vh; padding: 28px clamp(18px, 4vw, 64px) 48px; color: var(--text-primary, #edf4ff); background: var(--bg-canvas, #07111f); }
.comparison-header, .comparison-metric-heading, .comparison-chart-card > header { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.comparison-eyebrow { margin: 0 0 6px; color: var(--accent-primary, #22d3ee); font-size: 12px; letter-spacing: .08em; text-transform: uppercase; }
.comparison-header h1 { margin: 0; font-size: clamp(24px, 3vw, 36px); }
.comparison-header p:last-child { margin: 6px 0 0; color: var(--text-muted, #9aabc1); }
.dashboard-comparison button, .dashboard-comparison select, .dashboard-comparison input { font: inherit; color: inherit; }
.comparison-back, .comparison-chart-card button { border: 1px solid var(--border-panel, #31445d); border-radius: 8px; padding: 9px 12px; background: var(--bg-subtle, #101e30); cursor: pointer; }
.comparison-toolbar { display: grid; grid-template-columns: minmax(180px, 1fr) auto minmax(180px, 1fr) minmax(320px, 2fr); align-items: end; gap: 14px; margin: 28px 0 16px; padding: 16px; border: 1px solid var(--border-panel, #31445d); border-radius: 14px; background: var(--bg-panel, #0c192a); }
.comparison-toolbar label { display: grid; gap: 6px; color: var(--text-muted, #9aabc1); font-size: 12px; }
.comparison-toolbar select, .comparison-toolbar input { width: 100%; min-width: 0; border: 1px solid var(--border-panel, #31445d); border-radius: 7px; padding: 9px 10px; color: var(--text-primary, #edf4ff); background: var(--bg-subtle, #101e30); }
.comparison-versus { padding: 0 2px 10px; color: var(--text-muted, #9aabc1); }
.comparison-date-controls { display: grid; grid-template-columns: minmax(130px, .8fr) 1fr 1fr; gap: 10px; }
.comparison-range-summary { margin: 12px 0 18px; color: var(--text-muted, #9aabc1); font-size: 12px; }
.comparison-metrics { display: grid; gap: 18px; }
.comparison-metric { padding: 18px; border: 1px solid var(--border-panel, #31445d); border-radius: 14px; background: var(--bg-panel, #0c192a); }
.comparison-metric-heading { margin-bottom: 14px; }
.comparison-metric-heading h2 { margin: 0; font-size: 18px; }
.comparison-metric-heading p, .comparison-metric-heading > span { margin: 5px 0 0; color: var(--text-muted, #9aabc1); font-size: 12px; }
.comparison-chart-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.comparison-chart-card { min-width: 0; padding: 14px; border: 1px solid var(--border-panel, #31445d); border-radius: 10px; background: var(--bg-subtle, #101e30); }
.comparison-chart-card > header h3 { overflow: hidden; margin: 0; font-size: 13px; text-overflow: ellipsis; white-space: nowrap; }
.comparison-chart-card button { padding: 6px 9px; font-size: 11px; white-space: nowrap; }
.comparison-trend-svg { display: block; width: 100%; margin-top: 12px; overflow: visible; }
.comparison-grid-line { stroke: var(--grid-line, #26364a); stroke-width: 1; }
.comparison-trend-line { fill: none; stroke: var(--accent-primary, #22d3ee); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.comparison-trend-point { fill: var(--accent-primary, #22d3ee); stroke: var(--bg-panel, #0c192a); stroke-width: 1.5; }
.comparison-axis-label { fill: var(--text-muted, #9aabc1); font-size: 10px; }
.comparison-chart-endpoint { margin: 0; color: var(--text-muted, #9aabc1); font-size: 11px; font-variant-numeric: tabular-nums; }
.comparison-empty { padding: 24px; border: 1px dashed var(--border-panel, #31445d); border-radius: 12px; color: var(--text-muted, #9aabc1); text-align: center; }
@media (max-width: 960px) { .comparison-toolbar { grid-template-columns: 1fr 1fr; } .comparison-versus { display: none; } .comparison-date-controls { grid-column: 1 / -1; } }
@media (max-width: 680px) { .comparison-header { align-items: flex-start; flex-direction: column; } .comparison-toolbar, .comparison-date-controls, .comparison-chart-grid { grid-template-columns: 1fr; } .comparison-date-controls { grid-column: auto; } }
</style>
