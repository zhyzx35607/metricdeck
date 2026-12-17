<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'

export interface DashboardPdfChart {
  id: string
  name: string
  description: string
  html: string
}

const props = defineProps<{
  open: boolean
  title: string
  dateRange: string
  metricNames: string[]
  charts: DashboardPdfChart[]
  scenario?: string
}>()

const emit = defineEmits<{ close: [] }>()

const selectedChartIds = ref<string[]>([])
const descriptions = reactive<Record<string, string>>({})

const selectedCharts = computed(() => props.charts.filter(chart => selectedChartIds.value.includes(chart.id)))

watch(() => props.open, (open) => {
  if (open) selectedChartIds.value = props.charts.map(chart => chart.id)
}, { immediate: true })

watch(() => props.charts, (charts) => {
  const availableIds = new Set(charts.map(chart => chart.id))
  selectedChartIds.value = selectedChartIds.value.filter(id => availableIds.has(id))
  for (const chart of charts) descriptions[chart.id] ??= chart.description
}, { immediate: true })

function toggleChart(chartId: string, checked: boolean) {
  selectedChartIds.value = checked
    ? [...selectedChartIds.value, chartId]
    : selectedChartIds.value.filter(id => id !== chartId)
}

function printReport() {
  window.print()
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="dashboard-pdf-export" data-testid="dashboard-pdf-export">
      <div class="export-backdrop" aria-hidden="true" @click="emit('close')"></div>
      <section class="export-dialog" role="dialog" aria-modal="true" aria-labelledby="pdf-export-title">
        <header class="export-toolbar">
          <div>
            <p class="toolbar-eyebrow">仪表盘报告</p>
            <h2 id="pdf-export-title">导出打印版 PDF</h2>
          </div>
          <button type="button" class="close-button" aria-label="关闭 PDF 导出" @click="emit('close')">×</button>
        </header>

        <div class="export-workspace">
          <aside class="chart-picker" aria-label="选择报告图表">
            <h3>报告图表</h3>
            <p>选择要放入报告的图表，并补充图表说明。</p>
            <label v-for="chart in charts" :key="chart.id" class="chart-option" :for="`pdf-chart-${chart.id}`">
              <input
                :id="`pdf-chart-${chart.id}`"
                type="checkbox"
                :data-testid="`dashboard-pdf-select-${chart.id}`"
                :checked="selectedChartIds.includes(chart.id)"
                @change="toggleChart(chart.id, ($event.target as HTMLInputElement).checked)"
              />
              <span>{{ chart.name }}</span>
            </label>
            <p v-if="!charts.length" class="empty-picker">当前仪表盘没有可导出的图表。</p>
            <p v-else-if="!selectedCharts.length" class="empty-picker">请选择至少一个图表以生成报告。</p>
            <button
              type="button"
              class="print-button"
              data-testid="dashboard-pdf-print"
              :disabled="!selectedCharts.length"
              @click="printReport"
            >
              打印 / 另存为 PDF
            </button>
            <small class="print-hint">在打印窗口中选择“另存为 PDF”即可保存报告。</small>
          </aside>

          <main class="report-preview" data-testid="dashboard-pdf-report" aria-label="PDF 报告预览">
            <article class="report-page">
              <header class="report-header">
                <div>
                  <p class="report-brand">MetricDeck · 指标报告</p>
                  <h1>{{ title }}</h1>
                  <p class="report-date">日期范围：{{ dateRange }}</p>
                  <p v-if="metricNames.length" class="report-metrics">指标：{{ metricNames.join('、') }}</p>
                </div>
                <span v-if="scenario" class="scenario-label">{{ scenario }}</span>
              </header>

              <section v-if="selectedCharts.length" class="report-charts" aria-label="所选图表">
                <article
                  v-for="chart in selectedCharts"
                  :key="chart.id"
                  class="report-chart"
                  :data-testid="`dashboard-pdf-chart-${chart.id}`"
                  :aria-label="`${chart.name} 图表`"
                >
                  <header class="report-chart-heading">
                    <h2>{{ chart.name }}</h2>
                    <span>{{ dateRange }}</span>
                  </header>
                  <div class="report-chart-content" v-html="chart.html"></div>
                  <label class="chart-description">
                    <span>图表说明</span>
                    <textarea v-model="descriptions[chart.id]" rows="2" :aria-label="`${chart.name} 图表说明`"></textarea>
                  </label>
                </article>
              </section>
              <p v-else class="preview-empty">选择左侧图表后，报告预览会显示图表和说明。</p>

              <footer class="report-footer">生成于 {{ new Date().toLocaleDateString('zh-CN') }} · MetricDeck</footer>
            </article>
          </main>
        </div>
      </section>
    </div>
  </Teleport>
</template>

<style scoped>
.dashboard-pdf-export {
  --pdf-ink: #172033;
  --pdf-muted: #526176;
  --pdf-border: #d7dee8;
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: grid;
  place-items: center;
  color: #172033;
  font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
}

.export-backdrop {
  position: absolute;
  inset: 0;
  background: rgba(4, 10, 22, 0.76);
}

.export-dialog {
  position: relative;
  display: flex;
  flex-direction: column;
  width: min(1440px, calc(100vw - 40px));
  height: min(920px, calc(100vh - 40px));
  overflow: hidden;
  border: 1px solid #cbd5e1;
  border-radius: 16px;
  background: #edf2f7;
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.38);
}

.export-toolbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  background: #fff;
  border-bottom: 1px solid var(--pdf-border);
}

.export-toolbar h2,
.export-toolbar p,
.chart-picker h3,
.chart-picker p,
.report-header h1,
.report-header p,
.report-chart-heading h2 {
  margin: 0;
}

.toolbar-eyebrow,
.report-brand {
  color: #0875a7;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.export-toolbar h2 {
  margin-top: 3px;
  font-size: 20px;
}

.close-button {
  width: 36px;
  height: 36px;
  border: 1px solid var(--pdf-border);
  border-radius: 8px;
  background: #fff;
  color: #263449;
  font-size: 24px;
  line-height: 1;
  cursor: pointer;
}

.export-workspace {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  min-height: 0;
  flex: 1 1 auto;
}

.chart-picker {
  overflow-y: auto;
  padding: 22px 18px;
  background: #f8fafc;
  border-right: 1px solid var(--pdf-border);
}

.chart-picker h3 {
  font-size: 15px;
}

.chart-picker > p {
  margin-top: 6px;
  margin-bottom: 18px;
  color: var(--pdf-muted);
  font-size: 12px;
  line-height: 1.5;
}

.chart-option {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 0;
  border-bottom: 1px solid #e4e9f0;
  color: #263449;
  font-size: 13px;
  font-weight: 650;
  cursor: pointer;
}

.chart-option input {
  margin: 1px 0 0;
  accent-color: #0875a7;
}

.empty-picker {
  color: #64748b;
  font-size: 12px;
}

.print-button {
  width: 100%;
  margin-top: 22px;
  padding: 11px 12px;
  border: 0;
  border-radius: 8px;
  background: #0875a7;
  color: #fff;
  font-size: 13px;
  font-weight: 750;
  cursor: pointer;
}

.print-button:disabled {
  background: #9aabba;
  cursor: not-allowed;
}

.print-hint {
  display: block;
  margin-top: 8px;
  color: #64748b;
  font-size: 11px;
  line-height: 1.5;
}

.report-preview {
  overflow: auto;
  padding: 28px;
}

.report-page {
  width: min(100%, 850px);
  min-height: 1080px;
  margin: 0 auto;
  padding: 42px 48px 34px;
  display: flex;
  flex-direction: column;
  background: #fff;
  color: var(--pdf-ink);
  box-shadow: 0 4px 24px rgba(15, 23, 42, 0.12);
}

.report-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  padding-bottom: 22px;
  border-bottom: 2px solid #0875a7;
}

.report-header h1 {
  margin-top: 8px;
  font-size: 25px;
  line-height: 1.25;
}

.report-date {
  margin-top: 9px !important;
  color: var(--pdf-muted);
  font-size: 12px;
}

.report-metrics {
  margin-top: 6px !important;
  color: #334155;
  font-size: 11px;
  line-height: 1.5;
}

.scenario-label {
  max-width: 180px;
  padding: 6px 9px;
  border-radius: 5px;
  background: #e7f4fa;
  color: #075985;
  font-size: 11px;
  font-weight: 700;
}

.report-charts {
  display: grid;
  gap: 22px;
  padding-top: 24px;
}

.report-chart {
  min-width: 0;
  padding: 16px 18px 13px;
  border: 1px solid var(--pdf-border);
  border-radius: 8px;
  break-inside: avoid;
  page-break-inside: avoid;
}

.report-chart-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.report-chart-heading h2 {
  font-size: 16px;
}

.report-chart-heading span {
  color: var(--pdf-muted);
  font-size: 10px;
}

.report-chart-content {
  --bg-canvas: #fff;
  --bg-stage: #fff;
  --bg-subtle: #f1f5f9;
  --bg-panel: #fff;
  --bg-panel-elevated: #f8fafc;
  --border-panel: #d7dee8;
  --border-strong: #9ab7c9;
  --text-primary: #172033;
  --text-secondary: #334155;
  --text-muted: #64748b;
  --accent-primary: #0875a7;
  --accent-secondary: #5664b8;
  --accent-success: #16794b;
  --accent-warning: #a85b00;
  --accent-danger: #bd3346;
  --grid-line: #dfe6ee;
  width: 100%;
  min-height: 180px;
  color: #172033;
}

.report-chart-content :deep(> *) {
  max-width: 100%;
}

.report-chart-content :deep(.trend-chart-drilldown-layout) {
  height: auto;
}

.report-chart-content :deep(.trend-chart-drilldown-layout .trend-panel) {
  flex: none;
  height: auto;
}

.report-chart-content :deep(svg) {
  display: block;
  width: 100% !important;
  height: auto !important;
  max-height: 390px !important;
}

.chart-description {
  display: block;
  margin-top: 10px;
  color: var(--pdf-muted);
  font-size: 10px;
  font-weight: 700;
}

.chart-description textarea {
  display: block;
  width: 100%;
  min-height: 38px;
  margin-top: 4px;
  padding: 6px 8px;
  resize: vertical;
  border: 1px solid #e1e7ef;
  border-radius: 4px;
  background: #fbfcfe;
  color: var(--pdf-ink);
  font: inherit;
  font-size: 11px;
  line-height: 1.45;
}

.preview-empty {
  margin: 26px 0;
  color: var(--pdf-muted);
  font-size: 13px;
}

.report-footer {
  margin-top: auto;
  padding-top: 18px;
  color: #718096;
  font-size: 9px;
  text-align: right;
}

@media (max-width: 760px) {
  .export-dialog {
    width: calc(100vw - 16px);
    height: calc(100vh - 16px);
  }

  .export-workspace {
    grid-template-columns: 200px minmax(0, 1fr);
  }

  .report-preview {
    padding: 12px;
  }

  .report-page {
    min-height: 0;
    padding: 24px 20px;
  }
}

@media print {
  .dashboard-pdf-export {
    position: static !important;
    inset: auto !important;
    display: block !important;
    width: auto !important;
    color: #172033 !important;
  }

  .export-backdrop,
  .export-toolbar,
  .chart-picker {
    display: none !important;
  }

  .export-dialog,
  .export-workspace,
  .report-preview {
    display: block !important;
    width: auto !important;
    height: auto !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    overflow: visible !important;
    border: 0 !important;
    border-radius: 0 !important;
    background: #fff !important;
    box-shadow: none !important;
  }

  .report-page {
    display: block !important;
    width: auto !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    background: #fff !important;
    color: #172033 !important;
    box-shadow: none !important;
  }

  .report-charts {
    display: block !important;
    padding-top: 24px !important;
  }

  .report-chart {
    margin-bottom: 16px !important;
    border-color: #cbd5e1 !important;
    border-radius: 0 !important;
  }

  .chart-description textarea {
    padding: 0 !important;
    border: 0 !important;
    background: transparent !important;
    color: #263449 !important;
    resize: none !important;
  }

  .report-footer {
    margin-top: 16px !important;
  }
}
</style>

<style>
@page {
  size: A4 portrait;
  margin: 14mm;
}

@media print {
  html,
  body {
    width: auto !important;
    height: auto !important;
    min-height: 0 !important;
    margin: 0 !important;
    background: #fff !important;
    color: #172033 !important;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }

  body:has(> .dashboard-pdf-export) > :not(.dashboard-pdf-export) {
    display: none !important;
  }
}
</style>
