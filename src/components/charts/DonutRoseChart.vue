<template>
  <section class="deck-panel rose-panel" data-testid="donut-rose-chart">
    <header class="panel-header">
      <div>
        <h3 class="panel-title">{{ title }}</h3>
        <p class="panel-subtitle">{{ subtitle }}</p>
      </div>
      <button
        type="button"
        class="mode-pill"
        data-testid="rose-mode-toggle"
        @click="isNightingale = !isNightingale"
      >
        {{ isNightingale ? 'Polar Rose' : 'Ring Donut' }}
      </button>
    </header>

    <div class="rose-body">
      <div class="rose-svg-wrap">
        <svg
          viewBox="0 0 290 260"
          class="rose-svg"
          role="img"
          :aria-label="title"
        >
          <!-- Subtle concentric polar reference rings -->
          <circle cx="145" cy="130" r="44" class="polar-guide" />
          <circle cx="145" cy="130" r="78" class="polar-guide" />
          <circle cx="145" cy="130" r="112" class="polar-guide" />

          <g>
            <path
              v-for="arc in arcs"
              :key="arc.id"
              :d="arc.path"
              :fill="arc.color"
              class="rose-sector"
              :class="{
                'is-active': activeSector?.id === arc.id,
                'is-dimmed': hoveredId !== null && hoveredId !== arc.id
              }"
              data-testid="rose-sector-path"
              @mouseenter="hoveredId = arc.id"
              @mouseleave="hoveredId = null"
              @click="selectSector(arc.id)"
            />
          </g>

          <!-- Center readout -->
          <circle cx="145" cy="130" r="36" class="center-disc" />
          <text x="145" y="123" text-anchor="middle" class="center-label">
            {{ activeSector ? activeSector.percentage + '%' : 'TOTAL' }}
          </text>
          <text x="145" y="143" text-anchor="middle" class="center-value">
            {{ activeSector ? formatCompact(activeSector.value) : formatCompact(totalValue) }}
          </text>
        </svg>
      </div>

      <ul class="rose-legend" role="list">
        <li
          v-for="arc in arcs"
          :key="arc.id"
          class="legend-item"
          :class="{ 'is-highlighted': activeSector?.id === arc.id }"
          data-testid="rose-legend-item"
          @mouseenter="hoveredId = arc.id"
          @mouseleave="hoveredId = null"
          @click="selectSector(arc.id)"
        >
          <span class="legend-swatch" :style="{ backgroundColor: arc.color }" />
          <div class="legend-meta">
            <div class="legend-row-top">
              <span class="legend-name">{{ arc.name }}</span>
              <span class="legend-pct">{{ arc.percentage.toFixed(1) }}%</span>
            </div>
            <div class="legend-row-sub">
              <span>{{ arc.value.toLocaleString('en-US') }} {{ arc.unit }}</span>
              <span v-if="arc.description" class="legend-desc">{{ arc.description }}</span>
            </div>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { RoseSectorItem } from '../../types/dashboard'
import { computeRoseSectors } from '../../utils/geometry'

const props = defineProps<{
  title: string
  subtitle: string
  sectors: RoseSectorItem[]
}>()

const emit = defineEmits<{
  (e: 'sector-select', sector: RoseSectorItem): void
}>()

const isNightingale = ref(true)
const hoveredId = ref<string | null>(null)
const lockedId = ref<string | null>(null)

const arcs = computed(() =>
  computeRoseSectors(props.sectors, {
    cx: 145,
    cy: 130,
    innerRadius: 42,
    minOuterRadius: 68,
    maxOuterRadius: 114,
    nightingale: isNightingale.value
  })
)

const totalValue = computed(() => props.sectors.reduce((sum, s) => sum + s.value, 0))

const activeSector = computed(() => {
  const targetId = hoveredId.value ?? lockedId.value
  if (!targetId) return null
  return arcs.value.find((a) => a.id === targetId) ?? null
})

function selectSector(id: string): void {
  lockedId.value = lockedId.value === id ? null : id
  const found = props.sectors.find((s) => s.id === id)
  if (found) {
    emit('sector-select', found)
  }
}

function formatCompact(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`
  if (num >= 10_000) return `${(num / 1_000).toFixed(1)}k`
  return num.toLocaleString('en-US')
}
</script>

<style scoped>
.rose-panel {
  height: 100%;
}

.mode-pill {
  background: var(--bg-subtle);
  color: var(--accent-primary);
  border: 1px solid var(--border-panel);
  border-radius: 999px;
  padding: 4px 11px;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.18s ease;
  white-space: nowrap;
}

.mode-pill:hover {
  border-color: var(--accent-primary);
}

.rose-body {
  flex: 1;
  display: grid;
  grid-template-columns: 265px 1fr;
  align-items: center;
  gap: 10px;
  padding: 8px 16px 12px;
  min-height: 0;
}

.rose-svg-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
}

.rose-svg {
  width: 100%;
  max-width: 265px;
  height: auto;
  overflow: visible;
}

.polar-guide {
  fill: none;
  stroke: var(--grid-line);
  stroke-dasharray: 3 3;
}

.rose-sector {
  cursor: pointer;
  transform-origin: 145px 130px;
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease, filter 0.2s ease;
}

.rose-sector.is-active {
  transform: scale(1.055);
  filter: drop-shadow(0 0 10px rgba(34, 211, 238, 0.38));
}

.rose-sector.is-dimmed {
  opacity: 0.42;
}

.center-disc {
  fill: var(--bg-panel-elevated);
  stroke: var(--border-panel);
  stroke-width: 1.5;
}

.center-label {
  fill: var(--text-muted);
  font-size: 10.5px;
  font-weight: 700;
  letter-spacing: 0.06em;
}

.center-value {
  fill: var(--text-primary);
  font-size: 15px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.rose-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
  overflow-y: auto;
  max-height: 250px;
}

.legend-item {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 6px 9px;
  border-radius: 8px;
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.legend-item:hover,
.legend-item.is-highlighted {
  background: var(--bg-subtle);
  border-color: var(--border-panel);
}

.legend-swatch {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  margin-top: 4px;
  flex-shrink: 0;
}

.legend-meta {
  flex: 1;
  min-width: 0;
}

.legend-row-top {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 6px;
}

.legend-name {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text-primary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.legend-pct {
  font-size: 12px;
  font-weight: 700;
  color: var(--accent-primary);
  font-variant-numeric: tabular-nums;
}

.legend-row-sub {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 2px;
}

.legend-desc {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 155px;
}
</style>
