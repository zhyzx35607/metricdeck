<template>
  <article class="deck-panel kpi-card" :class="`metric-alert-${alertStatus}`" data-testid="kpi-ticker-card">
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
        :aria-label="`${metric.label} sparkline`"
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

    <div class="kpi-footer">
      <span class="footer-hint">{{ metric.cumulative ? 'Cumulative observations' : 'Rolling 8-window telemetry' }}</span>
      <button
        v-if="metric.cumulative"
        type="button"
        class="metric-detail-trigger"
        :data-testid="`metric-detail-open-${metric.id}`"
        @click="$emit('open-details', metric.id)"
      >
        {{ goalActive ? 'View goal' : 'Metric details' }}
      </button>
      <span v-else class="footer-range">Min {{ minSpark }} · Peak {{ maxSpark }}</span>
    </div>

    <div class="metric-state-row" :class="`state-${alertStatus}`" :title="alertReason">
      <strong :data-testid="`metric-status-${metric.id}`">{{ alertStatus.toUpperCase() }}</strong>
      <span v-if="alertStatus !== 'healthy'">{{ alertReason }}</span>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import type { KpiMetric } from '../../types/dashboard'
import type { MetricAlertStatus } from '../../features/metric-alerts/thresholds'
import { buildSparklinePolyline } from '../../utils/geometry'

const props = withDefaults(
  defineProps<{
    metric: KpiMetric
    animate?: boolean
    alertStatus?: MetricAlertStatus
    alertReason?: string
    goalActive?: boolean
  }>(),
  {
    animate: true,
    alertStatus: 'healthy',
    alertReason: '',
    goalActive: false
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
  if (rafHandle !== null) cancelAnimationFrame(rafHandle)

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

const formattedValue = computed(() => {
  if (!Number.isFinite(displayNumber.value)) return '—'
  const decimals = props.metric.decimals ?? 0
  return displayNumber.value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })
})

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
