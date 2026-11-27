<template>
  <section class="deck-panel spatial-panel" data-testid="spatial-grid-map">
    <header class="panel-header">
      <div>
        <h3 class="panel-title">{{ title }}</h3>
        <p class="panel-subtitle">{{ subtitle }}</p>
      </div>

      <div class="heat-scale" aria-label="Utilization intensity scale">
        <span class="scale-pill band-low">&lt;45% Low</span>
        <span class="scale-pill band-balanced">45–75% Optimal</span>
        <span class="scale-pill band-high">76–89% High</span>
        <span class="scale-pill band-critical">≥90% Peak</span>
      </div>
    </header>

    <div class="spatial-content">
      <div
        class="matrix-grid"
        :style="{ gridTemplateColumns: `repeat(${columns || 4}, minmax(0, 1fr))` }"
      >
        <button
          v-for="cell in cells"
          :key="cell.id"
          type="button"
          class="matrix-cell"
          :class="[
            `band-${classifyUtilizationBand(cell.utilization)}`,
            { 'is-selected': selectedCell?.id === cell.id }
          ]"
          data-testid="spatial-cell-item"
          @click="handleSelect(cell)"
        >
          <div class="cell-head">
            <span class="cell-code">{{ cell.code }}</span>
            <span class="cell-zone">{{ cell.zone }}</span>
          </div>
          <div class="cell-name">{{ cell.name }}</div>

          <div class="cell-meter-row">
            <div class="meter-track">
              <div
                class="meter-fill"
                :style="{ width: `${Math.min(100, Math.max(0, cell.utilization))}%` }"
              />
            </div>
            <span class="cell-util">{{ cell.utilization.toFixed(1) }}%</span>
          </div>

          <div class="cell-foot">
            <span>{{ cell.capacityLabel }}</span>
            <span class="cell-load">{{ cell.loadValue }} {{ cell.loadUnit }}</span>
          </div>
        </button>
      </div>

      <!-- Drill-down inspector drawer strip -->
      <aside v-if="selectedCell" class="drilldown-card" data-testid="spatial-drilldown">
        <div class="drill-header">
          <div>
            <span class="drill-badge">{{ selectedCell.code }} · {{ selectedCell.zone }}</span>
            <h4 class="drill-title">{{ selectedCell.name }}</h4>
          </div>
          <div class="drill-kpi">
            <span class="drill-kpi-val">{{ selectedCell.utilization.toFixed(1) }}%</span>
            <span class="drill-kpi-lbl">Occupancy / Duty</span>
          </div>
        </div>

        <div class="drill-metrics">
          <div
            v-for="sub in selectedCell.subMetrics"
            :key="sub.label"
            class="sub-metric-box"
            :class="`status-${sub.status || 'optimal'}`"
          >
            <span class="sub-label">{{ sub.label }}</span>
            <strong class="sub-value">{{ sub.value }}</strong>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { SpatialCell } from '../../types/dashboard'
import { classifyUtilizationBand } from '../../utils/geometry'

const props = withDefaults(
  defineProps<{
    title: string
    subtitle: string
    columns?: number
    cells: SpatialCell[]
  }>(),
  {
    columns: 4
  }
)

const emit = defineEmits<{
  (e: 'cell-select', cell: SpatialCell): void
}>()

const selectedId = ref<string>(props.cells[0]?.id ?? '')

watch(
  () => props.cells,
  (next) => {
    if (!next.some((c) => c.id === selectedId.value)) {
      selectedId.value = next[0]?.id ?? ''
    }
  }
)

const selectedCell = computed(
  () => props.cells.find((c) => c.id === selectedId.value) ?? props.cells[0] ?? null
)

function handleSelect(cell: SpatialCell): void {
  selectedId.value = cell.id
  emit('cell-select', cell)
}
</script>

<style scoped>
.spatial-panel {
  height: 100%;
}

.heat-scale {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}

.scale-pill {
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 6px;
  border: 1px solid var(--border-panel);
}

.scale-pill.band-low {
  color: #38bdf8;
  background: rgba(56, 189, 248, 0.1);
}

.scale-pill.band-balanced {
  color: var(--accent-success);
  background: rgba(52, 211, 153, 0.12);
}

.scale-pill.band-high {
  color: var(--accent-warning);
  background: rgba(251, 191, 36, 0.12);
}

.scale-pill.band-critical {
  color: var(--accent-danger);
  background: rgba(251, 113, 133, 0.14);
}

.spatial-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px 14px;
  min-height: 0;
}

.matrix-grid {
  display: grid;
  gap: 10px;
}

.matrix-cell {
  text-align: left;
  padding: 11px 12px;
  border-radius: 10px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-panel);
  color: var(--text-primary);
  cursor: pointer;
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.matrix-cell:hover {
  transform: translateY(-2px);
  border-color: var(--border-strong);
}

.matrix-cell.is-selected {
  border-color: var(--accent-primary);
  box-shadow: 0 0 0 1px var(--accent-primary), 0 8px 20px -8px rgba(34, 211, 238, 0.35);
}

.cell-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 10.5px;
}

.cell-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-weight: 700;
  color: var(--accent-primary);
}

.cell-zone {
  color: var(--text-muted);
}

.cell-name {
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cell-meter-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.meter-track {
  flex: 1;
  height: 6px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.2);
  overflow: hidden;
}

.meter-fill {
  height: 100%;
  border-radius: 999px;
  transition: width 0.35s ease;
}

.band-low .meter-fill {
  background: #38bdf8;
}

.band-balanced .meter-fill {
  background: var(--accent-success);
}

.band-high .meter-fill {
  background: var(--accent-warning);
}

.band-critical .meter-fill {
  background: var(--accent-danger);
}

.cell-util {
  font-size: 12px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}

.cell-foot {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: var(--text-muted);
}

.cell-load {
  font-weight: 600;
  color: var(--text-secondary);
}

.drilldown-card {
  border-radius: 10px;
  padding: 10px 14px;
  background: var(--bg-panel-elevated);
  border: 1px solid var(--border-panel);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.drill-header {
  display: flex;
  align-items: center;
  gap: 18px;
  min-width: 270px;
}

.drill-badge {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  font-weight: 700;
  color: var(--accent-primary);
}

.drill-title {
  margin: 2px 0 0;
  font-size: 14px;
  font-weight: 800;
}

.drill-kpi {
  display: flex;
  flex-direction: column;
  padding-left: 14px;
  border-left: 1px solid var(--grid-line);
}

.drill-kpi-val {
  font-size: 18px;
  font-weight: 800;
  color: var(--accent-primary);
  font-variant-numeric: tabular-nums;
}

.drill-kpi-lbl {
  font-size: 10.5px;
  color: var(--text-muted);
}

.drill-metrics {
  flex: 1;
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.sub-metric-box {
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--bg-subtle);
  border-left: 3px solid var(--accent-success);
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.sub-metric-box.status-elevated {
  border-left-color: var(--accent-warning);
}

.sub-metric-box.status-critical {
  border-left-color: var(--accent-danger);
}

.sub-label {
  font-size: 10.5px;
  color: var(--text-muted);
}

.sub-value {
  font-size: 13px;
  font-weight: 700;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}
</style>
