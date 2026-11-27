<template>
  <section class="deck-panel trend-panel" data-testid="spark-trend-chart">
    <header class="panel-header">
      <div>
        <h3 class="panel-title">{{ config.title }}</h3>
        <p class="panel-subtitle">{{ config.subtitle }}</p>
      </div>
      <div class="trend-legend-bar">
        <span class="legend-chip">
          <i class="dot primary-dot" />
          {{ config.primaryLabel }} ({{ config.primaryUnit }})
        </span>
        <span class="legend-chip">
          <i class="dot secondary-dot" />
          {{ config.secondaryLabel }} ({{ config.secondaryUnit }})
        </span>
        <span class="legend-chip threshold-chip">
          Threshold {{ config.warningThreshold }} {{ config.primaryUnit }}
        </span>
      </div>
    </header>

    <div class="trend-canvas-wrap" @mouseleave="activeIndex = null">
      <svg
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
          <text :x="svgWidth - padding.right + 8" :y="tick.y + 4" text-anchor="start" class="axis-label secondary-axis">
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
            WARN {{ config.warningThreshold }} {{ config.primaryUnit }}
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
          v-if="geometry.secondaryLinePath"
          :d="geometry.secondaryLinePath"
          fill="none"
          stroke="var(--accent-secondary)"
          stroke-width="2.2"
          stroke-dasharray="5 4"
          stroke-linecap="round"
          data-testid="trend-secondary-path"
        />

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
            :r="activeIndex === coord.index ? 5 : 3.2"
            :class="{ 'is-breach': coord.primaryValue >= config.warningThreshold }"
            class="point-primary"
          />
          <circle
            :cx="coord.x"
            :cy="coord.secondaryY"
            :r="activeIndex === coord.index ? 4.5 : 2.8"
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
        </g>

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
        <div class="tt-time">{{ activeCoord.timestamp }} Window</div>
        <div class="tt-row">
          <span>{{ config.primaryLabel }}:</span>
          <strong :class="{ 'breach-text': activeCoord.primaryValue >= config.warningThreshold }">
            {{ activeCoord.primaryValue }} {{ config.primaryUnit }}
          </strong>
        </div>
        <div class="tt-row">
          <span>{{ config.secondaryLabel }}:</span>
          <strong>{{ activeCoord.secondaryValue }} {{ config.secondaryUnit }}</strong>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TrendSeriesConfig } from '../../types/dashboard'
import { computeDualAxisTrend } from '../../utils/geometry'

const props = defineProps<{
  config: TrendSeriesConfig
}>()

const svgWidth = 680
const svgHeight = 228
const padding = { top: 18, right: 52, bottom: 28, left: 52 }

const activeIndex = ref<number | null>(null)

const geometry = computed(() =>
  computeDualAxisTrend(props.config.points, {
    width: svgWidth,
    height: svgHeight,
    padding,
    warningThreshold: props.config.warningThreshold
  })
)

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
  if (activeIndex.value === null) return null
  return geometry.value.coordinates[activeIndex.value] ?? null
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
}

.trend-legend-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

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
  min-height: 0;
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

.hit-column {
  cursor: crosshair;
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
