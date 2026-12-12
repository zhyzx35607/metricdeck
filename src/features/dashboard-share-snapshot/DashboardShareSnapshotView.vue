<template>
  <main ref="reportRef" class="share-report" :data-theme="snapshot.theme" data-testid="dashboard-share-view">
    <header class="share-toolbar" data-snapshot-exclude>
      <a class="brand" href="#" aria-label="MetricDeck">MetricDeck</a>
      <div class="toolbar-actions">
        <button type="button" data-testid="dashboard-share-copy-link" @click="copyLink">复制分享链接</button>
        <button type="button" data-testid="dashboard-share-download-png" @click="downloadPng">下载图片</button>
        <button type="button" data-testid="dashboard-share-print" @click="printReport">打印</button>
      </div>
    </header>

    <section class="report-content">
      <header class="report-heading">
        <div>
          <p class="eyebrow">{{ snapshot.dataset.organizationTag }} · 只读分享快照</p>
          <h1>{{ snapshot.title }}</h1>
          <p class="subtitle">{{ snapshot.dataset.subtitle }}</p>
        </div>
        <dl class="snapshot-meta">
          <div>
            <dt>数据范围</dt>
            <dd data-testid="dashboard-share-date-range">{{ snapshot.dateRange }}</dd>
          </div>
          <div>
            <dt>快照生成时间</dt>
            <dd data-testid="dashboard-share-generated-at">{{ formatDateTime(snapshot.generatedAt) }}</dd>
          </div>
          <div>
            <dt>数据更新时间</dt>
            <dd data-testid="dashboard-share-updated-at">{{ formatDateTime(dataset.updatedAt) }}</dd>
          </div>
          <div>
            <dt>数据刷新状态</dt>
            <dd class="refresh-state" :data-status="snapshot.refreshStatus ?? 'static'" data-testid="dashboard-share-refresh-status">{{ refreshStatusLabel }}</dd>
          </div>
        </dl>
      </header>

      <section class="filter-summary" aria-label="当前筛选条件" data-testid="dashboard-share-filters">
        <div class="filter-heading">
          <h2>快照筛选</h2>
          <p>按发布时保存的范围和筛选条件只读展示。</p>
        </div>
        <dl class="filter-list">
          <div>
            <dt>数据范围</dt>
            <dd>{{ snapshot.dateRange }}</dd>
          </div>
          <div>
            <dt>趋势日期范围</dt>
            <dd>{{ derivedDateRangeLabel }}</dd>
          </div>
          <div>
            <dt>指标</dt>
            <dd>{{ selectedMetricNames.join('、') || '未选择指标' }}</dd>
          </div>
          <div>
            <dt>趋势聚焦</dt>
            <dd>{{ trendFilterLabel }}</dd>
          </div>
          <div>
            <dt>事件聚焦</dt>
            <dd>{{ eventFilterLabel }}</dd>
          </div>
        </dl>
      </section>

      <section class="metric-strip" aria-label="快照指标">
        <article v-for="metric in visibleMetrics" :key="metric.id" class="metric-card" :data-testid="`dashboard-share-metric-${metric.id}`">
          <p>{{ metric.label }}</p>
          <strong>{{ formatMetric(metric.value, metric.decimals) }}</strong>
          <span>{{ metric.unit }} <span :class="metric.deltaPercent < 0 ? 'delta-down' : 'delta-up'">{{ metric.deltaPercent >= 0 ? '+' : '' }}{{ metric.deltaPercent.toFixed(1) }}%</span></span>
        </article>
        <p v-if="!visibleMetrics.length" class="empty-note">此快照没有选中的指标。</p>
      </section>

      <section class="trend-panel" aria-label="指标趋势">
        <div class="section-heading">
          <div>
            <h2>{{ trendTitle }}</h2>
            <p>{{ trendSubtitle }}</p>
          </div>
          <div class="legend">
            <span><i class="primary-dot" />{{ trendLabels.primary }}（{{ trendUnits.primary }}）</span>
            <span v-if="trendLabels.secondary"><i class="secondary-dot" />{{ trendLabels.secondary }}（{{ trendUnits.secondary }}）</span>
          </div>
        </div>
        <svg v-if="trendPoints.length" class="trend-chart" viewBox="0 0 1000 330" role="img" :aria-label="trendTitle">
          <g v-for="tick in 5" :key="tick">
            <line x1="72" x2="970" :y1="gridY(tick - 1)" :y2="gridY(tick - 1)" class="grid-line" />
          </g>
          <line v-if="thresholdY !== null" x1="72" x2="970" :y1="thresholdY" :y2="thresholdY" class="threshold-line" />
          <text v-if="thresholdY !== null" x="965" :y="thresholdY - 5" text-anchor="end" class="chart-note">警戒 {{ dataset.trend.warningThreshold }} {{ trendUnits.primary }}</text>
          <g v-for="marker in eventMarkers" :key="marker.event.id" :data-business-event-id="marker.event.id" data-testid="dashboard-share-event-marker">
            <rect v-if="marker.isRange" :x="marker.startX" y="38" :width="Math.max(2, marker.endX - marker.startX)" height="246" :fill="marker.event.color" fill-opacity=".13" />
            <line v-else :x1="marker.startX" :x2="marker.startX" y1="38" y2="284" :stroke="marker.event.color" stroke-width="2" stroke-dasharray="5 4" />
            <rect :x="marker.labelX" :y="42 + marker.row * 19" :width="marker.labelWidth" height="16" rx="3" :fill="marker.event.color" />
            <text :x="marker.labelX + 5" :y="54 + marker.row * 19" class="event-label">{{ marker.event.title }}</text>
          </g>
          <polyline v-if="trendPrimaryPoints" :points="trendPrimaryPoints" class="primary-line" />
          <polyline v-if="trendSecondaryPoints" :points="trendSecondaryPoints" class="secondary-line" />
          <g v-for="(point, index) in trendPoints" :key="`${point.timestamp}-${index}`">
            <text v-if="shouldShowTrendLabel(index)" :x="trendX(index)" y="313" text-anchor="middle" class="axis-label">{{ formatTrendLabel(point.timestamp) }}</text>
          </g>
        </svg>
        <p v-else class="empty-note">所选时间范围内没有趋势数据。</p>
      </section>

      <section v-if="visibleEvents.length" class="events-panel" aria-label="业务事件" data-testid="dashboard-share-events">
        <div class="section-heading"><div><h2>业务事件</h2><p>趋势图中的彩色标记对应以下事件。</p></div></div>
        <ul class="event-list">
          <li v-for="event in visibleEvents" :key="event.id">
            <i :style="{ backgroundColor: event.color }" />
            <div><strong>{{ event.title }}</strong><span>{{ event.startDate }}<template v-if="event.endDate !== event.startDate"> 至 {{ event.endDate }}</template></span><p v-if="event.description">{{ event.description }}</p></div>
          </li>
        </ul>
      </section>

      <section v-if="layoutCards.length" class="layout-section" aria-label="仪表盘图表布局">
        <div class="section-heading"><div><h2>仪表盘图表</h2><p>按发布时保存的卡片位置展示。</p></div></div>
        <div class="saved-layout" :style="layoutStyle">
          <article v-for="card in layoutCards" :key="card.id" class="saved-card" :style="cardStyle(card)" :data-testid="`dashboard-share-card-${card.kind}`">
            <h3>{{ chartNames[card.kind] }}</h3>
            <div v-if="card.kind === 'rose'" class="compact-list">
              <div v-for="sector in dataset.roseSectors" :key="sector.id"><span>{{ sector.name }}</span><strong>{{ formatMetric(sector.value) }} {{ sector.unit }}</strong></div>
            </div>
            <div v-else-if="card.kind === 'alerts'" class="compact-list">
              <div v-for="alert in dataset.alerts.slice(0, 4)" :key="alert.id"><span>{{ alert.message }}</span><strong>{{ alert.time }}</strong></div>
              <p v-if="!dataset.alerts.length" class="empty-note">暂无运行日志</p>
            </div>
            <div v-else-if="card.kind === 'spatial'" class="compact-list">
              <div v-for="cell in dataset.spatialCells.slice(0, 5)" :key="cell.id"><span>{{ cell.name }}</span><strong>{{ cell.utilization }}% · {{ cell.loadValue }} {{ cell.loadUnit }}</strong></div>
            </div>
            <div v-else-if="card.kind === 'sankey'" class="compact-list">
              <div v-for="(flow, index) in (dataset.advanced?.flows ?? []).slice(0, 5)" :key="`${flow.from}-${flow.to}-${index}`"><span>{{ flow.from }} → {{ flow.to }}</span><strong>{{ flow.weight }}</strong></div>
            </div>
            <div v-else-if="card.kind === 'radar'" class="compact-list">
              <div v-for="series in (dataset.advanced?.series ?? []).slice(0, 4)" :key="series.name"><span>{{ series.name }}</span><strong>{{ series.values.join(' · ') }}</strong></div>
            </div>
            <div v-else-if="card.kind === 'flame'" class="compact-list">
              <div v-for="span in (dataset.advanced?.spans ?? []).slice(0, 5)" :key="`${span.name}-${span.start}`"><span>{{ span.name }}</span><strong>{{ span.duration }} ms</strong></div>
            </div>
            <div v-else-if="card.kind === 'topology'" class="compact-list">
              <div v-for="node in (dataset.advanced?.nodes ?? []).slice(0, 6)" :key="node.id"><span>{{ node.id }}</span><strong>{{ node.health }}%</strong></div>
            </div>
            <div v-else-if="card.kind === 'box'" class="compact-list">
              <div v-for="distribution in (dataset.advanced?.distributions ?? []).slice(0, 5)" :key="distribution.name"><span>{{ distribution.name }}</span><strong>{{ formatDistribution(distribution.samples) }}</strong></div>
            </div>
            <div v-else-if="card.kind === 'gauge'" class="compact-list">
              <div v-for="gauge in (dataset.advanced?.gauges ?? []).slice(0, 5)" :key="gauge.name"><span>{{ gauge.name }}</span><strong>{{ gauge.value }} / {{ gauge.threshold }}</strong></div>
            </div>
            <div v-else-if="card.kind === 'goal'" class="compact-list">
              <div v-for="metric in visibleMetrics.slice(0, 4)" :key="metric.id"><span>{{ metric.label }}</span><strong>{{ formatMetric(metric.value, metric.decimals) }} {{ metric.unit }}</strong></div>
            </div>
            <div v-else-if="card.kind === 'trend'" class="mini-trend">
              <span>{{ trendLabels.primary }} · {{ trendPoints.length }} 个数据点</span><strong>{{ formatMetric(trendPoints.at(-1)?.primary ?? null) }} {{ trendUnits.primary }}</strong>
            </div>
          </article>
        </div>
      </section>
      <footer class="report-footer">MetricDeck · 只读快照 · 数据更新时间 {{ dataset.updatedAt }}</footer>
    </section>
    <p class="action-status" role="status" aria-live="polite" data-snapshot-exclude>{{ actionMessage }}</p>
  </main>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { BusinessEvent } from '../business-event-annotations/events'
import { normalizeBusinessEventState } from '../business-event-annotations/events'
import { businessEventTrendWindow } from '../chart-annotations/locate'
import { chartNames, type LayoutCard } from '../../utils/layout'
import { captureStageSvg, exportStagePng } from '../../utils/snapshot'
import type { DashboardDataset } from '../../types/dashboard'
import type { DashboardShareSnapshot } from './snapshot'

const props = defineProps<{ snapshot: DashboardShareSnapshot }>()
const reportRef = ref<HTMLElement | null>(null)
const actionMessage = ref('')
const dataset = computed<DashboardDataset>(() => props.snapshot.dataset)
const refreshStatusLabels = {
  static: '静态快照',
  connecting: '连接中',
  live: '实时',
  fallback: '模拟数据',
  stopped: '已停止'
} as const
const refreshStatusLabel = computed(() => refreshStatusLabels[props.snapshot.refreshStatus ?? 'static'])
const visibleMetrics = computed(() => {
  const selected = new Set(props.snapshot.filters.selectedMetricIds)
  return dataset.value.kpis.filter(metric => selected.has(metric.id))
})
const selectedMetricNames = computed(() => visibleMetrics.value.map(metric => metric.label))
const derivedDateRangeLabel = computed(() => {
  const range = props.snapshot.filters.derivedDateRange
  if (!range || (!range.startDate && !range.endDate)) return '未筛选'
  return `${range.startDate || '不限'} 至 ${range.endDate || '不限'}`
})
const eventState = computed(() => normalizeBusinessEventState(dataset.value.businessEvents))
const visibleEvents = computed(() => {
  const events = eventState.value.hidden ? [] : eventState.value.events
  const focused = props.snapshot.filters.focusedBusinessEventId
  return focused ? events.filter(event => event.id === focused) : events
})
const focusedBusinessEvent = computed(() => visibleEvents.value.find(event => event.id === props.snapshot.filters.focusedBusinessEventId))
const trendFilterLabel = computed(() => {
  const metricId = props.snapshot.filters.focusedTrendMetricId
  if (!metricId) return '全部趋势'
  return dataset.value.kpis.find(metric => metric.id === metricId)?.label ?? '所选趋势指标不可用'
})
const eventFilterLabel = computed(() => {
  const eventId = props.snapshot.filters.focusedBusinessEventId
  if (!eventId) return '全部事件'
  return eventState.value.events.find(event => event.id === eventId)?.title ?? '所选事件不可用'
})
const layoutCards = computed(() => [...props.snapshot.layout].sort((a, b) => a.y - b.y || a.x - b.x))
const trendMetricIds = computed(() => [
  dataset.value.kpis.find(metric => metric.label === dataset.value.trend.primaryLabel)?.id ?? 'trend-primary',
  dataset.value.kpis.find(metric => metric.label === dataset.value.trend.secondaryLabel)?.id ?? 'trend-secondary'
])
const focusedMetric = computed(() => {
  const metric = visibleMetrics.value.find(item => item.id === props.snapshot.filters.focusedTrendMetricId)
  return focusedBusinessEvent.value || trendMetricIds.value.includes(metric?.id ?? '') ? undefined : metric
})
const trendPoints = computed(() => {
  if (focusedMetric.value) {
    const values = focusedMetric.value.sparkline.length
      ? focusedMetric.value.sparkline
      : focusedMetric.value.value === null ? [] : [focusedMetric.value.value]
    return values.map((primary, index) => ({ timestamp: `第 ${index + 1} 期`, primary, secondary: 0 }))
  }
  const points = dataset.value.trend.points
  return focusedBusinessEvent.value
    ? businessEventTrendWindow(points, focusedBusinessEvent.value.startDate, focusedBusinessEvent.value.endDate)
    : points
})
const trendLabels = computed(() => focusedMetric.value
  ? { primary: focusedMetric.value.label, secondary: '' }
  : { primary: dataset.value.trend.primaryLabel, secondary: dataset.value.trend.secondaryLabel })
const trendUnits = computed(() => focusedMetric.value
  ? { primary: focusedMetric.value.unit, secondary: '' }
  : { primary: dataset.value.trend.primaryUnit, secondary: dataset.value.trend.secondaryUnit })
const trendTitle = computed(() => focusedMetric.value ? `${focusedMetric.value.label}趋势` : dataset.value.trend.title)
const trendSubtitle = computed(() => focusedMetric.value
  ? `最近 ${trendPoints.value.length} 期历史记录`
  : `${dataset.value.trend.subtitle} · ${trendPoints.value.length} 个数据点`)
const primaryValues = computed(() => trendPoints.value.map(point => point.primary))
const secondaryValues = computed(() => focusedMetric.value ? [] : trendPoints.value.map(point => point.secondary))
const primaryScale = computed(() => valueScale(primaryValues.value))
const secondaryScale = computed(() => valueScale(secondaryValues.value))
const trendPrimaryPoints = computed(() => polyline(primaryValues.value, primaryScale.value))
const trendSecondaryPoints = computed(() => polyline(secondaryValues.value, secondaryScale.value))
const thresholdY = computed(() => {
  if (focusedMetric.value || !Number.isFinite(dataset.value.trend.warningThreshold)) return null
  return scaleY(dataset.value.trend.warningThreshold, primaryScale.value)
})
const eventMarkers = computed(() => {
  if (focusedMetric.value || !trendPoints.value.length || !visibleEvents.value.length || eventState.value.hidden) return []
  const datedPoints = trendPoints.value.map(point => Date.parse(`${point.timestamp.slice(0, 10)}T00:00:00Z`)).filter(Number.isFinite)
  if (!datedPoints.length) return []
  const minDate = Math.min(...datedPoints), maxDate = Math.max(...datedPoints)
  const duration = Math.max(1, maxDate - minDate)
  return visibleEvents.value.flatMap((event, index) => {
    const start = Date.parse(`${event.startDate}T00:00:00Z`), end = Date.parse(`${event.endDate}T00:00:00Z`)
    if (!Number.isFinite(start) || !Number.isFinite(end) || end < minDate || start > maxDate) return []
    const clippedStart = Math.max(minDate, start), clippedEnd = Math.min(maxDate, end)
    const startX = 72 + ((clippedStart - minDate) / duration) * 898
    const endX = 72 + ((clippedEnd - minDate) / duration) * 898
    const labelWidth = Math.min(150, Math.max(64, event.title.length * 8 + 12))
    return [{ event, startX, endX, isRange: clippedEnd > clippedStart, row: index % 3, labelWidth, labelX: Math.max(72, Math.min(970 - labelWidth, (startX + endX) / 2 - labelWidth / 2)) }]
  })
})
const layoutStyle = computed(() => ({ gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gridTemplateRows: 'repeat(6, minmax(72px, auto))' }))

function valueScale(values: number[]): { min: number; max: number } {
  const finite = values.filter(Number.isFinite)
  if (!finite.length) return { min: 0, max: 1 }
  const min = Math.min(...finite), max = Math.max(...finite)
  const padding = Math.max((max - min) * .14, Math.abs(max || min) * .04, 1)
  return { min: min - padding, max: max + padding }
}
function scaleY(value: number, scale: { min: number; max: number }): number {
  return 278 - ((value - scale.min) / (scale.max - scale.min || 1)) * 220
}
function trendX(index: number): number { return trendPoints.value.length < 2 ? 521 : 72 + (index / (trendPoints.value.length - 1)) * 898 }
function polyline(values: number[], scale: { min: number; max: number }): string {
  if (!values.length) return ''
  return values.map((value, index) => `${values.length < 2 ? 521 : 72 + (index / (values.length - 1)) * 898},${scaleY(value, scale)}`).join(' ')
}
function gridY(index: number): number { return 58 + index * 55 }
function shouldShowTrendLabel(index: number): boolean {
  const stride = Math.max(1, Math.ceil(trendPoints.value.length / 8))
  return index === 0 || index === trendPoints.value.length - 1 || index % stride === 0
}
function formatTrendLabel(timestamp: string): string { return timestamp.length >= 10 ? timestamp.slice(5, 10) : timestamp }
function formatMetric(value: number | null | undefined, decimals = 2): string {
  return value === null || value === undefined || !Number.isFinite(value) ? '暂无数据' : value.toLocaleString('zh-CN', { maximumFractionDigits: decimals })
}
function formatDistribution(samples: number[]): string {
  if (!samples.length) return '暂无数据'
  const sorted = [...samples].sort((a, b) => a - b)
  return `${formatMetric(sorted[0])} – ${formatMetric(sorted.at(-1))}`
}
function formatDateTime(value: string): string {
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toLocaleString('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }) : value
}
function cardStyle(card: LayoutCard): Record<string, string> {
  return { gridColumn: `${card.x + 1} / span ${card.w}`, gridRow: `${card.y + 1} / span ${card.h}` }
}
async function copyLink(): Promise<void> {
  const link = window.location.href
  let copied = false
  try {
    await navigator.clipboard.writeText(link)
    copied = true
  } catch {
    const field = document.createElement('textarea')
    field.value = link
    field.style.position = 'fixed'
    field.style.opacity = '0'
    try {
      document.body.append(field)
      field.select()
      copied = document.execCommand('copy')
    } catch {
      copied = false
    } finally {
      field.remove()
    }
  }
  actionMessage.value = copied ? '分享链接已复制。' : '复制失败，请从浏览器地址栏手动复制分享链接。'
}
async function downloadPng(): Promise<void> {
  if (!reportRef.value) return
  actionMessage.value = '正在生成图片…'
  try {
    await exportStagePng(captureStageSvg(reportRef.value), `${safeFilename(props.snapshot.title)}-分享快照.png`)
    actionMessage.value = '图片已下载。'
  } catch {
    actionMessage.value = '图片生成失败，请使用打印功能另存为 PDF。'
  }
}
function printReport(): void { window.print() }
function safeFilename(value: string): string { return value.replace(/[\\/:*?"<>|]/g, '-').slice(0, 60) || 'MetricDeck' }
</script>

<style scoped>
.share-report {
  --report-bg: #081020; --report-panel: rgba(13, 23, 42, .92); --report-border: rgba(148, 163, 184, .2);
  --report-text: #f8fafc; --report-muted: #9aacc3; --report-primary: #22d3ee; --report-secondary: #818cf8;
  min-height: 100vh; background: var(--report-bg); color: var(--report-text); font: 14px/1.45 Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}
.share-report[data-theme='clean-light'] { --report-bg: #f1f5f9; --report-panel: rgba(255,255,255,.94); --report-border: rgba(100,116,139,.22); --report-text: #0f172a; --report-muted: #64748b; --report-primary: #0284c7; --report-secondary: #4f46e5; }
.share-report[data-theme='emerald-ops'] { --report-bg: #09221b; --report-panel: rgba(15,50,38,.94); --report-border: rgba(52,211,153,.2); --report-text: #ecfdf5; --report-muted: #9dcab6; --report-primary: #34d399; --report-secondary: #22d3ee; }
.share-report[data-theme='amber-industrial'] { --report-bg: #22180d; --report-panel: rgba(56,38,18,.94); --report-border: rgba(251,191,36,.2); --report-text: #fff7e6; --report-muted: #d0b995; --report-primary: #fbbf24; --report-secondary: #fb7185; }
.share-toolbar { position: sticky; z-index: 2; top: 0; display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 12px max(24px, calc((100vw - 1280px) / 2)); background: color-mix(in srgb, var(--report-bg) 88%, transparent); border-bottom: 1px solid var(--report-border); backdrop-filter: blur(12px); }
.brand { color: var(--report-primary); font-weight: 800; font-size: 17px; text-decoration: none; letter-spacing: .03em; }
.toolbar-actions { display: flex; gap: 8px; }
.toolbar-actions button { border: 1px solid var(--report-border); border-radius: 7px; background: var(--report-panel); color: var(--report-text); padding: 8px 12px; cursor: pointer; }
.toolbar-actions button:hover { border-color: var(--report-primary); }
.report-content { max-width: 1280px; margin: 0 auto; padding: 32px 24px 44px; }
.report-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 32px; margin-bottom: 22px; }
.eyebrow { margin: 0 0 7px; color: var(--report-primary); font-size: 11px; text-transform: uppercase; letter-spacing: .13em; }
h1,h2,h3,p { margin-top: 0; }
h1 { margin-bottom: 6px; font-size: clamp(25px, 3vw, 38px); line-height: 1.15; }
.subtitle { margin: 0; color: var(--report-muted); }
.snapshot-meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 18px; margin: 0; padding: 12px 15px; border: 1px solid var(--report-border); border-radius: 10px; background: var(--report-panel); }
.snapshot-meta div { min-width: 120px; }
.snapshot-meta dt { color: var(--report-muted); font-size: 11px; }
.snapshot-meta dd { margin: 4px 0 0; font-size: 13px; font-weight: 650; overflow-wrap: anywhere; }
.snapshot-meta .refresh-state { display: inline-flex; align-items: center; gap: 6px; }
.refresh-state::before { width: 7px; height: 7px; border-radius: 50%; background: var(--report-muted); content: ''; }
.refresh-state[data-status='live']::before { background: #34d399; }.refresh-state[data-status='connecting']::before { background: #fbbf24; }.refresh-state[data-status='fallback']::before,.refresh-state[data-status='stopped']::before { background: #fb7185; }
.filter-summary { display: grid; gap: 12px; margin: 0 0 18px; padding: 15px 17px; border: 1px solid var(--report-border); border-radius: 11px; background: var(--report-panel); }
.filter-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
.filter-heading h2 { margin: 0; font-size: 14px; }
.filter-heading p { margin: 0; color: var(--report-muted); font-size: 11px; }
.filter-list { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px 18px; margin: 0; }
.filter-list div { display: grid; gap: 3px; min-width: 0; }
.filter-list dt { color: var(--report-muted); font-size: 10px; }
.filter-list dd { margin: 0; overflow-wrap: anywhere; font-size: 11px; font-weight: 650; }
.metric-strip { display: grid; grid-template-columns: repeat(auto-fit, minmax(175px, 1fr)); gap: 12px; margin: 0 0 18px; }
.metric-card,.trend-panel,.events-panel,.saved-card { border: 1px solid var(--report-border); border-radius: 11px; background: var(--report-panel); }
.metric-card { display: grid; gap: 5px; padding: 14px 16px; }
.metric-card p { margin: 0; color: var(--report-muted); font-size: 12px; }
.metric-card strong { font-size: clamp(21px, 2.6vw, 29px); font-variant-numeric: tabular-nums; }
.metric-card > span { color: var(--report-muted); font-size: 11px; }
.delta-up { color: #34d399; }.delta-down { color: #fb7185; }
.trend-panel,.events-panel { padding: 19px 20px 13px; margin-bottom: 18px; }
.section-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 20px; }
.section-heading h2 { margin: 0; font-size: 17px; }
.section-heading p { margin: 4px 0 0; color: var(--report-muted); font-size: 11px; }
.legend { display: flex; flex-wrap: wrap; gap: 16px; color: var(--report-muted); font-size: 11px; }
.legend span { display: inline-flex; align-items: center; gap: 6px; }
.legend i { width: 8px; height: 8px; border-radius: 50%; }.primary-dot { background: var(--report-primary); }.secondary-dot { background: var(--report-secondary); }
.trend-chart { display: block; width: 100%; height: auto; margin-top: 6px; overflow: visible; }
.grid-line { stroke: var(--report-border); stroke-width: 1; }.threshold-line { stroke: #f59e0b; stroke-width: 1.5; stroke-dasharray: 7 5; }
.primary-line,.secondary-line { fill: none; stroke-linejoin: round; stroke-linecap: round; stroke-width: 3; }.primary-line { stroke: var(--report-primary); }.secondary-line { stroke: var(--report-secondary); stroke-dasharray: 6 4; }
.axis-label,.chart-note { fill: var(--report-muted); font-size: 11px; }.event-label { fill: #fff; font: 700 10px Inter, sans-serif; }
.event-list { display: grid; grid-template-columns: repeat(auto-fit,minmax(240px,1fr)); gap: 12px 22px; list-style: none; margin: 17px 0 4px; padding: 0; }
.event-list li { display: flex; gap: 10px; align-items: flex-start; }.event-list li > i { flex: 0 0 9px; height: 9px; margin-top: 5px; border-radius: 50%; }.event-list li div { display: grid; gap: 3px; }.event-list strong { font-size: 12px; }.event-list span,.event-list p { margin: 0; color: var(--report-muted); font-size: 11px; }
.layout-section { margin-top: 21px; }.layout-section > .section-heading { margin: 0 0 11px; }
.saved-layout { display: grid; gap: 10px; }.saved-card { min-width: 0; padding: 12px; overflow: hidden; }.saved-card h3 { margin: 0 0 8px; color: var(--report-primary); font-size: 12px; }
.compact-list { display: grid; gap: 6px; color: var(--report-muted); font-size: 10px; }.compact-list > div { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; border-bottom: 1px solid var(--report-border); padding-bottom: 4px; }.compact-list strong { color: var(--report-text); text-align: right; }.mini-trend { display: flex; flex-direction: column; gap: 8px; color: var(--report-muted); font-size: 10px; }.mini-trend strong { color: var(--report-text); font-size: 16px; }
.empty-note { margin: 0; color: var(--report-muted); font-size: 12px; }.report-footer { margin-top: 20px; color: var(--report-muted); font-size: 10px; text-align: right; }.action-status { position: fixed; right: 16px; bottom: 12px; margin: 0; padding: 8px 12px; border-radius: 6px; background: var(--report-panel); color: var(--report-text); font-size: 12px; }
@media (max-width: 740px) { .report-heading { flex-direction: column; }.snapshot-meta { width: 100%; gap: 8px 12px; }.snapshot-meta div { min-width: 0; }.filter-heading { align-items: flex-start; flex-direction: column; gap: 4px; }.filter-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }.toolbar-actions { gap: 5px; }.toolbar-actions button { padding: 7px 8px; font-size: 11px; }.report-content { padding: 24px 14px 36px; }.share-toolbar { padding: 10px 14px; }.layout-section { overflow-x: auto; }.saved-layout { min-width: 760px; } }
@media print { .share-toolbar,.action-status { display: none !important; }.share-report { min-height: auto; print-color-adjust: exact; -webkit-print-color-adjust: exact; }.report-content { max-width: none; padding: 0; }.report-heading,.metric-strip,.trend-panel,.events-panel,.saved-card { break-inside: avoid; }.saved-layout { grid-template-rows: repeat(6,minmax(60px,auto)) !important; }.report-footer { margin-top: 12px; } }
</style>
