<template>
  <article class="deck-panel kpi-card" :class="`metric-alert-${alertStatus}`" data-testid="kpi-ticker-card" :data-metric-id="metric.id">
    <div class="kpi-top">
      <span class="kpi-label">{{ metric.label }}</span>
      <span class="kpi-badge" :class="trendStateClass" data-testid="kpi-delta-badge">
        <span class="badge-arrow">{{ metric.deltaPercent >= 0 ? '▲' : '▼' }}</span>
        {{ Math.abs(metric.deltaPercent).toFixed(1) }}%
      </span>
    </div>

    <div class="kpi-middle">
      <div class="kpi-number-group">
        <span class="kpi-value" :style="{ '--kpi-accent': accentColor }" data-testid="kpi-display-value">
          {{ formattedValue }}
        </span>
        <span class="kpi-unit">{{ metric.unit }}</span>
      </div>

      <svg
        class="kpi-spark"
        viewBox="0 0 112 34"
        width="112"
        height="34"
        role="img"
        :aria-label="`${metric.label} 迷你趋势图`"
      >
        <defs>
          <linearGradient :id="`spark-grad-${metric.id}`" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" :stop-color="accentColor" stop-opacity="0.38" />
            <stop offset="100%" :stop-color="accentColor" stop-opacity="0.0" />
          </linearGradient>
        </defs>
        <polygon v-if="sparkAreaPoints" :points="sparkAreaPoints" :fill="`url(#spark-grad-${metric.id})`" />
        <polyline
          v-if="sparkPolyline"
          :points="sparkPolyline"
          fill="none"
          :stroke="accentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <circle
          v-if="lastPoint"
          :cx="lastPoint.x"
          :cy="lastPoint.y"
          r="3.2"
          :fill="accentColor"
        />
      </svg>
    </div>

    <section v-if="trendGoalSummary" class="kpi-goal-progress kpi-trend-goal" data-testid="kpi-trend-goal-summary" :data-status="trendGoalSummary.status">
      <div class="kpi-goal-heading">
        <span>{{ trendGoalSummary.name }} {{ trendGoalSummary.target }}</span>
        <strong>{{ trendGoalSummary.label }}</strong>
      </div>
      <p v-if="trendGoalSummary.current !== null" class="kpi-goal-gap">最新有效值 {{ trendGoalSummary.current }}</p>
      <p class="kpi-goal-gap">{{ trendGoalSummary.gap }}</p>
      <p v-if="trendGoal?.config.value === 0" class="kpi-goal-gap">目标为 0，按差额判断达标，不计算完成百分比。</p>
    </section>

    <section v-if="goalSummaries.length" class="kpi-goal-progress" data-testid="kpi-goal-summary">
      <div
        v-for="summary in goalSummaries"
        :key="summary.period"
        class="kpi-period-goal"
        data-testid="kpi-goal-period-summary"
        :data-period="summary.period"
        :data-status="summary.status"
      >
        <div class="kpi-goal-heading">
          <span>{{ summary.label }}目标 {{ summary.target }} {{ metric.unit }}<small v-if="summary.direction === 'decrease'"> · 越低越好</small></span>
          <strong v-if="summary.completionPercent !== null">{{ Math.round(summary.completionPercent) }}%</strong>
          <strong v-else>{{ summary.statusLabel }}</strong>
        </div>
        <div
          v-if="summary.current !== null"
          class="kpi-goal-ruler"
          role="img"
          :aria-label="`${summary.label}当前值 ${summary.current} ${metric.unit}，目标线 ${summary.target} ${metric.unit}`"
        >
          <span class="kpi-goal-ruler-track" />
          <span class="kpi-goal-target-line" :style="{ left: `${summary.targetPosition}%` }" />
          <span class="kpi-goal-current-marker" :style="{ left: `${summary.currentPosition}%` }" />
        </div>
        <div class="kpi-goal-legend">
          <span>当前 {{ summary.current === null ? '暂无数据' : `${summary.current} ${metric.unit}` }}</span>
          <span>目标线 {{ summary.target }} {{ metric.unit }}</span>
        </div>
        <p class="kpi-goal-gap" :data-reached="summary.reached">
          {{ summary.gap }}<strong v-if="summary.completionPercent !== null"> · 完成 {{ Math.round(summary.completionPercent) }}%</strong>
        </p>
        <p v-if="summary.zeroTarget" class="kpi-goal-gap">目标为 0，按差额判断达标，不计算完成百分比。</p>
      </div>
    </section>
    <p v-else class="kpi-goal-progress kpi-goal-unset" data-testid="kpi-goal-unset-summary" role="status">
      尚未设置本周或本月目标，请点击“设置目标”配置。
    </p>

    <div class="kpi-footer">
      <span class="footer-hint">{{ metric.cumulative ? '累计指标' : '当前指标值' }}</span>
      <button
        type="button"
        class="metric-detail-trigger"
        :data-testid="`metric-detail-open-${metric.id}`"
        @click="$emit('open-details', metric.id)"
      >
        {{ goalActive ? '查看目标' : '设置目标' }}
      </button>
      <span v-if="!metric.cumulative" class="footer-range">最低 {{ minSpark }} · 最高 {{ maxSpark }}</span>
    </div>

    <div class="metric-state-row" :class="`state-${alertStatus}`" :title="alertReason">
      <strong :data-testid="`metric-status-${metric.id}`">{{ statusLabel }}</strong>
      <span v-if="alertStatus !== 'healthy'">{{ alertReason }}</span>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { KpiMetric } from '../../types/dashboard'
import type { MetricAlertStatus } from '../../features/metric-alerts/thresholds'
import { calculateGoalProgress } from '../../features/metric-goals/data/goal'
import type { MetricGoal } from '../../features/metric-goals/data/goal'
import { formatGoalLineValue, type MetricTrendGoal } from '../../features/chart-goal-lines/goalLines'
import { buildSparklinePolyline } from '../../utils/geometry'

const props = withDefaults(
  defineProps<{
    metric: KpiMetric
    animate?: boolean
    alertStatus?: MetricAlertStatus
    alertReason?: string
    goalActive?: boolean
    goals?: MetricGoal[]
    goalCurrentValue?: number | null
    goalObservations?: KpiMetric['observations']
    goalAsOfDate?: string
    trendGoal?: MetricTrendGoal | null
  }>(),
  {
    animate: true,
    alertStatus: 'healthy',
    alertReason: '',
    goalActive: false,
    goals: () => []
  }
)

defineEmits<{ (event: 'open-details', metricId: string): void }>()

const displayNumber = ref<number>(props.metric.value ?? Number.NaN)
let rafHandle: number | null = null

function animateValue(from: number, to: number): void {
  if (!props.animate || typeof requestAnimationFrame === 'undefined' || Math.abs(to - from) < 0.001) {
    displayNumber.value = to
    return
  }

  const duration = 460
  const start = performance.now()

  const tick = (now: number) => {
    const elapsed = now - start
    const progress = Math.min(1, elapsed / duration)
    // Cubic ease-out
    const eased = 1 - Math.pow(1 - progress, 3)
    displayNumber.value = from + (to - from) * eased
    if (progress < 1) {
      rafHandle = requestAnimationFrame(tick)
    } else {
      displayNumber.value = to
      rafHandle = null
    }
  }
  rafHandle = requestAnimationFrame(tick)
}

watch(
  () => props.metric.value,
  (next, prev) => {
    if (rafHandle !== null) {
      cancelAnimationFrame(rafHandle)
      rafHandle = null
    }
    if (next === null) displayNumber.value = Number.NaN
    else animateValue(prev ?? next, next)
  }
)

onBeforeUnmount(() => {
  if (rafHandle !== null && typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(rafHandle)
  }
})

const accentColor = computed(() => props.metric.accent || 'var(--accent-primary)')
const statusLabel = computed(() => ({ healthy: '正常', warning: '警告', critical: '严重' })[props.alertStatus])

const formattedValue = computed(() => {
  if (!Number.isFinite(displayNumber.value)) return '—'
  const decimals = props.metric.decimals ?? 0
  return displayNumber.value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })
})

const trendGoalSummary = computed(() => {
  if (!props.trendGoal) return null
  const { config, progress } = props.trendGoal
  const amount = (value: number) => formatGoalLineValue(value, props.metric.unit)
  let gap = '暂不计算差额'
  if (progress.gap !== null && progress.status !== null) {
    const difference = amount(Math.abs(progress.gap))
    if (progress.status === 'at') gap = '与目标持平'
    else if (config.direction === 'higher') gap = progress.status === 'met' ? `超过目标 ${difference}` : `距离目标还差 ${difference}`
    else gap = progress.status === 'met' ? `低于目标 ${difference}` : `比目标高 ${difference}`
  }
  return {
    name: config.name?.trim() || '目标线',
    target: amount(config.value),
    current: progress.current === null ? null : amount(progress.current),
    status: progress.status ?? 'unavailable',
    label: progress.status === null ? '暂无可用数据' : progress.status === 'missed' ? '未达标' : progress.status === 'at' ? '正好达到目标' : '达标',
    gap
  }
})

const goalSummaries = computed(() => [...props.goals]
  .sort((left, right) => Number(left.period === 'month') - Number(right.period === 'month'))
  .map(goal => {
    const progress = calculateGoalProgress(
      goal,
      props.goalCurrentValue === undefined ? props.metric.value : props.goalCurrentValue,
      props.goalObservations ?? props.metric.observations ?? [],
      props.goalAsOfDate,
      props.metric.cumulative ?? false
    )
    const amount = (value: number) => value.toLocaleString('zh-CN', { maximumFractionDigits: props.metric.decimals ?? 2 })
    let gap: string
    if (progress.current === null) gap = '暂无本期数据，暂时无法判断目标状态或计算差距'
    else if (goal.direction === 'decrease') {
      gap = progress.gap > 0
        ? `超过上限 ${amount(progress.gap)}`
        : progress.gap < 0 ? `已低于上限 ${amount(Math.abs(progress.gap))}` : '已达标'
    } else {
      gap = progress.gap > 0
        ? `还差 ${amount(progress.gap)}`
        : progress.gap < 0 ? `已超目标 ${amount(Math.abs(progress.gap))}` : '已达标'
    }
    const periodLabel = goal.period === 'week' ? '本周' : '本月'
    const targetPosition = progress.current === null ? 50 : rulerPosition(progress.target, progress.current)
    const currentPosition = progress.current === null ? 50 : rulerPosition(progress.current, progress.target)
    return {
      period: goal.period,
      label: periodLabel,
      direction: goal.direction,
      zeroTarget: goal.target === 0,
      target: amount(goal.target),
      gap,
      current: progress.current === null ? null : amount(progress.current),
      completionPercent: progress.completionPercent,
      targetPosition,
      currentPosition,
      reached: progress.reached,
      status: progress.current === null ? 'unavailable' : progress.reached ? 'met' : 'missed',
      statusLabel: progress.current === null ? '暂无数据' : progress.reached ? '已达标' : '未达标'
    }
  }))

function rulerPosition(value: number, otherValue: number): number {
  const lower = Math.min(value, otherValue)
  const upper = Math.max(value, otherValue)
  const padding = Math.max((upper - lower) * 0.15, Math.abs(upper) * 0.05, 1)
  return 8 + ((value - (lower - padding)) / (upper - lower + padding * 2)) * 84
}

const trendStateClass = computed(() => {
  const positiveIsGood = !props.metric.inverseTrend
  const isFavorable = positiveIsGood ? props.metric.deltaPercent >= 0 : props.metric.deltaPercent <= 0
  return isFavorable ? 'is-favorable' : 'is-adverse'
})

const sparkPolyline = computed(() => buildSparklinePolyline(props.metric.sparkline, 112, 34, 4))

const sparkAreaPoints = computed(() => {
  if (!sparkPolyline.value) return ''
  const parts = sparkPolyline.value.split(' ')
  if (parts.length < 2) return ''
  const firstX = parts[0]?.split(',')[0] ?? '4'
  const lastX = parts[parts.length - 1]?.split(',')[0] ?? '108'
  return `${sparkPolyline.value} ${lastX},32 ${firstX},32`
})

const lastPoint = computed(() => {
  if (!sparkPolyline.value) return null
  const parts = sparkPolyline.value.split(' ')
  const raw = parts[parts.length - 1]
  if (!raw) return null
  const [x, y] = raw.split(',').map(Number)
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null
  return { x, y }
})

const minSpark = computed(() => {
  if (!props.metric.sparkline.length) return '0'
  return Math.min(...props.metric.sparkline).toLocaleString('en-US')
})

const maxSpark = computed(() => {
  if (!props.metric.sparkline.length) return '0'
  return Math.max(...props.metric.sparkline).toLocaleString('en-US')
})
</script>

<style scoped>
.kpi-card {
  padding: 15px 18px 13px;
  justify-content: space-between;
  min-height: 126px;
  position: relative;
}

.kpi-card.metric-alert-warning { border-color: var(--accent-warning); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent-warning) 50%, transparent), var(--shadow-panel); }
.kpi-card.metric-alert-critical { border-color: var(--accent-danger); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent-danger) 60%, transparent), var(--shadow-panel); }
.metric-state-row { display: flex; align-items: center; gap: 8px; min-height: 12px; padding-top: 5px; border-top: 1px solid var(--grid-line); color: var(--text-muted); font-size: 9px; }
.metric-state-row strong { flex: none; letter-spacing: .08em; }
.metric-state-row span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.metric-state-row.state-warning strong { color: var(--accent-warning); }
.metric-state-row.state-critical strong { color: var(--accent-danger); }

.kpi-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.kpi-label {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-secondary);
  letter-spacing: 0.01em;
}

.kpi-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.kpi-badge.is-favorable {
  color: var(--accent-success);
  background: rgba(52, 211, 153, 0.14);
  border: 1px solid rgba(52, 211, 153, 0.3);
}

.kpi-badge.is-adverse {
  color: var(--accent-danger);
  background: rgba(251, 113, 133, 0.14);
  border: 1px solid rgba(251, 113, 133, 0.3);
}

.badge-arrow {
  font-size: 9px;
}

.kpi-middle {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
  margin: 8px 0 6px;
}

.kpi-number-group {
  display: flex;
  align-items: baseline;
  gap: 6px;
}

.kpi-value {
  font-size: 31px;
  font-weight: 800;
  line-height: 1.05;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  color: var(--text-primary);
  text-shadow: 0 0 22px color-mix(in srgb, var(--kpi-accent) 24%, transparent);
}

.kpi-unit {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
}

.kpi-spark {
  flex-shrink: 0;
  overflow: visible;
}

.kpi-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11px;
  color: var(--text-muted);
  border-top: 1px dashed var(--grid-line);
  padding-top: 7px;
}

.kpi-goal-progress { display: grid; gap: 3px; padding: 5px 8px; border-radius: 7px; background: var(--bg-subtle); color: var(--text-secondary); font-size: 9px; }
.kpi-period-goal { display: grid; gap: 3px; }
.kpi-period-goal + .kpi-period-goal { margin-top: 4px; padding-top: 7px; border-top: 1px solid var(--grid-line); }
.kpi-goal-heading, .kpi-goal-legend { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.kpi-goal-heading { color: var(--text-primary); font-weight: 650; }
.kpi-goal-heading strong { color: var(--accent-primary); font-variant-numeric: tabular-nums; }
.kpi-goal-ruler { position: relative; height: 10px; }
.kpi-goal-ruler-track { position: absolute; top: 4px; left: 4%; right: 4%; height: 2px; border-radius: 2px; background: var(--grid-line); }
.kpi-goal-target-line, .kpi-goal-current-marker { position: absolute; z-index: 1; transform: translateX(-50%); }
.kpi-goal-target-line { top: 0; height: 10px; border-left: 2px dashed var(--accent-warning); }
.kpi-goal-current-marker { top: 1px; width: 8px; height: 8px; border: 2px solid var(--bg-panel); border-radius: 50%; background: var(--accent-primary); }
.kpi-goal-legend { color: var(--text-muted); font-size: 8px; font-variant-numeric: tabular-nums; }
.kpi-goal-gap { margin: 0; color: var(--text-secondary); font-size: 9px; }
.kpi-goal-gap[data-reached="true"] { color: var(--accent-success); }
.kpi-goal-gap strong { color: var(--accent-primary); }
.kpi-trend-goal[data-status="met"] strong { color: var(--accent-success); }
.kpi-trend-goal[data-status="missed"] strong { color: var(--accent-danger); }

.footer-range {
  font-variant-numeric: tabular-nums;
}

.metric-detail-trigger {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--accent-primary);
  font: inherit;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
}
</style>
