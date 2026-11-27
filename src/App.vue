<template>
  <div class="metricdeck-root" :data-theme="themeMode">
    <AutoScaleStage
      ref="stageComponentRef"
      :mode="scaleMode"
      :design-width="1920"
      :design-height="1080"
    >
      <template #default="{ toggleFullscreen }">
        <main ref="cockpitDomRef" class="cockpit-canvas">
          <!-- Top Executive Masthead -->
          <header class="cockpit-topbar">
            <div class="brand-cluster">
              <div class="brand-badge">MD</div>
              <div>
                <div class="org-tag">{{ dataset.organizationTag }}</div>
                <h1 class="deck-main-title">{{ dataset.title }}</h1>
              </div>
            </div>

            <div class="topbar-center-pills">
              <button
                v-for="preset in quickScenarios"
                :key="preset.id"
                type="button"
                class="scenario-tab"
                :class="{ 'is-active': activeScenario === preset.id }"
                @click="switchScenario(preset.id)"
              >
                {{ preset.label }}
              </button>
            </div>

            <div class="topbar-controls">
              <div class="status-readout">
                <span class="live-indicator" :class="{ 'is-live': liveStreamEnabled }" />
                <span>{{ liveStreamEnabled ? 'LIVE STREAM' : 'SNAPSHOT' }} · {{ liveClock }}</span>
              </div>

              <button
                type="button"
                class="ctrl-btn"
                title="Switch Cyber Dark / Clean Light Theme"
                data-testid="topbar-theme-toggle"
                @click="toggleTheme"
              >
                {{ themeMode === 'cyber-dark' ? '☀ Light' : '☾ Dark' }}
              </button>

              <button
                type="button"
                class="ctrl-btn"
                title="Cycle Scale Mode (fit / fill / scroll)"
                data-testid="topbar-scale-cycle"
                @click="cycleScaleMode"
              >
                Scale: {{ scaleMode.toUpperCase() }}
              </button>

              <button
                type="button"
                class="ctrl-btn"
                title="Fullscreen Presentation (Shortcut: F)"
                @click="toggleFullscreen"
              >
                ⛶ Fullscreen
              </button>

              <button
                type="button"
                class="ctrl-btn studio-trigger"
                data-testid="open-studio-btn"
                @click="drawerOpen = true"
              >
                ⚙ Live Studio
              </button>
            </div>
          </header>

          <!-- Row 1: 4 Executive KPI Ticker Cards -->
          <section class="kpi-strip" aria-label="Key Performance Indicators">
            <KpiTickerCard
              v-for="kpi in dataset.kpis.slice(0, 4)"
              :key="kpi.id"
              :metric="kpi"
            />
          </section>

          <!-- Row 2: Main Analytical Cockpit Grid -->
          <section class="cockpit-main-grid">
            <!-- Left Column: Polar Nightingale Rose + Live Alert Stream -->
            <div class="col-left">
              <div class="slot-rose">
                <DonutRoseChart
                  :title="dataset.roseTitle"
                  :subtitle="dataset.roseSubtitle"
                  :sectors="dataset.roseSectors"
                />
              </div>
              <div class="slot-alerts">
                <AlertFeedTicker
                  :title="dataset.alertsTitle"
                  :alerts="dataset.alerts"
                />
              </div>
            </div>

            <!-- Right Column: Spatial Heatmap Matrix + Dual-Axis Trend Chart -->
            <div class="col-right">
              <div class="slot-spatial">
                <SpatialGridMap
                  :title="dataset.spatialTitle"
                  :subtitle="dataset.spatialSubtitle"
                  :columns="dataset.spatialColumns"
                  :cells="dataset.spatialCells"
                />
              </div>
              <div class="slot-trend">
                <SparkTrendChart :config="dataset.trend" />
              </div>
            </div>
          </section>
        </main>
      </template>
    </AutoScaleStage>

    <LiveStudioDrawer
      :open="drawerOpen"
      :dataset="dataset"
      :active-scenario="activeScenario"
      v-model:theme="themeMode"
      v-model:scale-mode="scaleMode"
      v-model:live-stream="liveStreamEnabled"
      @close="drawerOpen = false"
      @select-scenario="switchScenario"
      @apply-dataset="handleApplyCustomDataset"
      @export-svg="handleExportSvg"
      @export-html="handleExportHtml"
    />
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import AlertFeedTicker from './components/charts/AlertFeedTicker.vue'
import DonutRoseChart from './components/charts/DonutRoseChart.vue'
import KpiTickerCard from './components/charts/KpiTickerCard.vue'
import SparkTrendChart from './components/charts/SparkTrendChart.vue'
import SpatialGridMap from './components/charts/SpatialGridMap.vue'
import AutoScaleStage from './components/stage/AutoScaleStage.vue'
import LiveStudioDrawer from './components/studio/LiveStudioDrawer.vue'
import { cloneScenarioDataset } from './data/presets'
import type { DashboardDataset, ScaleMode, ScenarioId, ThemeMode } from './types/dashboard'
import {
  buildCombinedSvgSnapshot,
  buildHtmlSnapshotDocument,
  triggerFileDownload
} from './utils/snapshot'

const activeScenario = ref<ScenarioId>('smart-campus')
const dataset = ref<DashboardDataset>(cloneScenarioDataset('smart-campus'))
const themeMode = ref<ThemeMode>('cyber-dark')
const scaleMode = ref<ScaleMode>('fit')
const liveStreamEnabled = ref<boolean>(false)
const drawerOpen = ref<boolean>(false)
const cockpitDomRef = ref<HTMLElement | null>(null)

const quickScenarios: Array<{ id: ScenarioId; label: string }> = [
  { id: 'smart-campus', label: 'Smart Eco-Park' },
  { id: 'ai-compute', label: 'AI Compute Cluster' },
  { id: 'supply-chain', label: 'Global Supply Chain' }
]

const liveClock = ref<string>('10:15:00 UTC')
let streamTimer: ReturnType<typeof setInterval> | null = null

function syncDocumentTheme(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme)
  }
}

watch(themeMode, (next) => syncDocumentTheme(next), { immediate: true })

function switchScenario(id: ScenarioId): void {
  activeScenario.value = id
  dataset.value = cloneScenarioDataset(id)
}

function toggleTheme(): void {
  themeMode.value = themeMode.value === 'cyber-dark' ? 'clean-light' : 'cyber-dark'
}

function cycleScaleMode(): void {
  const order: ScaleMode[] = ['fit', 'fill', 'scroll']
  const nextIdx = (order.indexOf(scaleMode.value) + 1) % order.length
  scaleMode.value = order[nextIdx] ?? 'fit'
}

function handleApplyCustomDataset(custom: DashboardDataset): void {
  dataset.value = JSON.parse(JSON.stringify(custom)) as DashboardDataset
}

function simulateTelemetryTick(): void {
  const now = new Date()
  const hh = String(now.getUTCHours()).padStart(2, '0')
  const mm = String(now.getUTCMinutes()).padStart(2, '0')
  const ss = String(now.getUTCSeconds()).padStart(2, '0')
  liveClock.value = `${hh}:${mm}:${ss} UTC`

  const next = JSON.parse(JSON.stringify(dataset.value)) as DashboardDataset
  next.updatedAt = `${now.toISOString().slice(0, 19).replace('T', ' ')} UTC`

  next.kpis = next.kpis.map((kpi) => {
    const jitter = (Math.random() - 0.46) * (kpi.value * 0.015)
    const decimals = kpi.decimals ?? 0
    const updatedVal = Number(Math.max(0, kpi.value + jitter).toFixed(decimals))
    const nextSpark = [...kpi.sparkline.slice(1), updatedVal]
    return {
      ...kpi,
      value: updatedVal,
      sparkline: nextSpark
    }
  })

  next.spatialCells = next.spatialCells.map((cell) => {
    const delta = (Math.random() - 0.48) * 2.4
    const util = Number(Math.min(99.5, Math.max(18, cell.utilization + delta)).toFixed(1))
    return {
      ...cell,
      utilization: util
    }
  })

  if (next.trend.points.length >= 2) {
    const last = next.trend.points[next.trend.points.length - 1]!
    const pJitter = (Math.random() - 0.45) * (last.primary * 0.04)
    const sJitter = (Math.random() - 0.45) * Math.max(2, last.secondary * 0.06)
    const nextPoint = {
      timestamp: `${hh}:${mm}`,
      primary: Number(Math.max(1, last.primary + pJitter).toFixed(1)),
      secondary: Math.max(1, Math.round(last.secondary + sJitter))
    }
    next.trend.points = [...next.trend.points.slice(1), nextPoint]
  }

  dataset.value = next
}

watch(liveStreamEnabled, (running) => {
  if (streamTimer) {
    clearInterval(streamTimer)
    streamTimer = null
  }
  if (running) {
    simulateTelemetryTick()
    streamTimer = setInterval(simulateTelemetryTick, 2200)
  }
})

function handleExportSvg(): void {
  const svgContent = buildCombinedSvgSnapshot(dataset.value, themeMode.value)
  triggerFileDownload(`metricdeck-${dataset.value.id}-snapshot.svg`, svgContent, 'image/svg+xml')
}

function handleExportHtml(): void {
  const stageHtml = cockpitDomRef.value?.outerHTML ?? '<div>MetricDeck Stage</div>'
  const doc = buildHtmlSnapshotDocument(stageHtml, dataset.value, themeMode.value)
  triggerFileDownload(`metricdeck-${dataset.value.id}-snapshot.html`, doc, 'text/html')
}

onMounted(() => {
  syncDocumentTheme(themeMode.value)
})

onBeforeUnmount(() => {
  if (streamTimer) clearInterval(streamTimer)
})
</script>

<style scoped>
.metricdeck-root {
  width: 100%;
  height: 100%;
}

.cockpit-canvas {
  width: 1920px;
  height: 1080px;
  padding: 20px 26px 24px;
  display: grid;
  grid-template-rows: 68px 132px 1fr;
  gap: 16px;
}

.cockpit-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  border-radius: 14px;
  background: var(--bg-panel);
  border: 1px solid var(--border-panel);
  box-shadow: var(--shadow-panel);
}

.brand-cluster {
  display: flex;
  align-items: center;
  gap: 14px;
}

.brand-badge {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: linear-gradient(135deg, var(--accent-primary), var(--accent-secondary));
  color: #04111f;
  font-weight: 900;
  font-size: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  letter-spacing: -0.03em;
}

.org-tag {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--accent-primary);
}

.deck-main-title {
  margin: 1px 0 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.topbar-center-pills {
  display: flex;
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-panel);
}

.scenario-tab {
  padding: 7px 14px;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--text-secondary);
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.16s ease;
}

.scenario-tab.is-active {
  background: var(--accent-primary);
  color: #04111f;
}

.topbar-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-readout {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 12px;
  border-radius: 999px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-panel);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11.5px;
  color: var(--text-secondary);
}

.live-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--text-muted);
}

.live-indicator.is-live {
  background: var(--accent-success);
  box-shadow: 0 0 10px var(--accent-success);
}

.ctrl-btn {
  padding: 7px 12px;
  border-radius: 8px;
  border: 1px solid var(--border-panel);
  background: var(--bg-subtle);
  color: var(--text-primary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  transition: border-color 0.16s ease, background-color 0.16s ease;
}

.ctrl-btn:hover {
  border-color: var(--accent-primary);
}

.studio-trigger {
  background: linear-gradient(135deg, rgba(34, 211, 238, 0.2), rgba(129, 140, 248, 0.2));
  border-color: var(--border-strong);
  color: var(--accent-primary);
}

.kpi-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}

.cockpit-main-grid {
  display: grid;
  grid-template-columns: 710px 1fr;
  gap: 16px;
  min-height: 0;
}

.col-left {
  display: grid;
  grid-template-rows: 345px 1fr;
  gap: 16px;
  min-height: 0;
}

.col-right {
  display: grid;
  grid-template-rows: 1fr 315px;
  gap: 16px;
  min-height: 0;
}

.slot-rose,
.slot-alerts,
.slot-spatial,
.slot-trend {
  min-height: 0;
}
</style>
