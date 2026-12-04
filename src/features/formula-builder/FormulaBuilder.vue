<template>
  <div v-if="open" class="formula-overlay" data-testid="formula-builder" @click.self="emit('close')">
    <section class="formula-dialog" role="dialog" aria-modal="true" aria-labelledby="formula-builder-title">
      <header class="builder-header">
        <div>
          <p class="builder-eyebrow">Derived metric</p>
          <h2 id="formula-builder-title">Build a formula</h2>
        </div>
        <button class="close-button" type="button" aria-label="Close formula builder" data-testid="formula-close" @click="emit('close')">×</button>
      </header>

      <div class="builder-content">
        <section class="formula-workspace" aria-label="Formula editor">
          <div class="field-heading">
            <label for="formula-metric-search">Add a metric</label>
            <span>{{ filteredMetrics.length }} available</span>
          </div>
          <input
            id="formula-metric-search"
            v-model="search"
            class="builder-input search-input"
            type="search"
            placeholder="Search metrics"
            autocomplete="off"
            data-testid="formula-metric-search"
          />
          <div class="metric-picker" aria-label="Available metrics">
            <button
              v-for="metric in filteredMetrics"
              :key="metric.id"
              type="button"
              class="metric-option"
              :data-testid="`formula-metric-${metric.id}`"
              @click="insertMetric(metric.id)"
            >
              <span>{{ metric.label }}</span>
              <small>{{ formatMetricValue(metric.value) }} {{ metric.unit }}</small>
            </button>
            <p v-if="filteredMetrics.length === 0" class="empty-search">No matching metrics.</p>
          </div>

          <div class="field-heading expression-heading">
            <label for="formula-expression">Formula</label>
            <span>Use braces around metric names</span>
          </div>
          <textarea
            id="formula-expression"
            ref="expressionInput"
            v-model="expression"
            class="builder-input expression-input"
            rows="3"
            spellcheck="false"
            placeholder="{revenue} / {orders}"
            data-testid="formula-expression"
            @input="updateExpressionSelection"
            @click="updateExpressionSelection"
            @keyup="updateExpressionSelection"
          />
          <p class="formula-readable" data-testid="formula-readable">
            <span>Readable formula</span>
            <strong>{{ readableFormula || 'Choose metrics and operators to begin.' }}</strong>
          </p>
          <div class="operator-row" aria-label="Formula operators">
            <button v-for="operator in operators" :key="operator.label" :data-testid="`formula-operator-${operator.testId}`" type="button" @click="insertOperator(operator.value)">{{ operator.label }}</button>
            <button type="button" class="percent-operator" data-testid="formula-operator-percent" @click="insertOperator('percent(, )')">% of</button>
          </div>
          <p v-if="formulaError" class="formula-error" role="status">{{ formulaError }}</p>

          <div class="save-fields">
            <div class="form-field">
              <label for="formula-label">Display name / alias</label>
              <input id="formula-label" v-model="label" class="builder-input" maxlength="60" data-testid="formula-label" />
              <small class="field-help">This name appears in scorecards, charts, alerts, and saved views.</small>
            </div>
            <div class="form-field format-field">
              <label for="formula-format">Format</label>
              <select id="formula-format" v-model="format" class="builder-input" data-testid="formula-format">
                <option value="number">Number</option>
                <option value="currency">Currency (USD)</option>
                <option value="percent">Percentage</option>
              </select>
            </div>
          </div>
        </section>

        <aside class="formula-preview" aria-label="Formula preview">
          <div class="preview-heading">
            <div>
              <p class="builder-eyebrow">Live preview</p>
              <h3>{{ label.trim() || 'New metric' }}</h3>
              <p class="preview-formula">{{ readableFormula || 'Formula preview' }}</p>
            </div>
            <span class="preview-period">Current period</span>
          </div>
          <div class="preview-value-row" aria-live="polite" aria-atomic="true">
            <strong class="preview-value" data-testid="formula-preview-value">{{ formattedValue }}</strong>
            <span v-if="format === 'currency' && hasValue" class="preview-unit">USD</span>
            <span v-else-if="format === 'number' && result.value !== null" class="preview-unit">{{ resultUnit }}</span>
          </div>
          <div class="comparison-line" data-testid="formula-preview-change" :class="{ 'is-neutral': result.deltaPercent === null }">
            <strong v-if="result.deltaPercent !== null">{{ result.deltaPercent >= 0 ? '↑' : '↓' }} {{ Math.abs(result.deltaPercent).toFixed(1) }}%</strong>
            <strong v-else>—</strong>
            <span>
              <template v-if="result.previousValue !== null">vs. previous period </template>
              <span data-testid="formula-preview-previous">{{ result.previousValue === null ? comparisonLabel : formatValue(result.previousValue) }}</span>
            </span>
          </div>

          <div class="chart-preview" data-testid="formula-preview-chart">
            <svg viewBox="0 0 320 118" role="img" :aria-label="`${label || 'Derived metric'} preview trend chart`">
              <line x1="8" y1="18" x2="312" y2="18" />
              <line x1="8" y1="58" x2="312" y2="58" />
              <line x1="8" y1="98" x2="312" y2="98" />
              <path v-for="(segment, index) in chartSegments" :key="index" :d="segment" />
              <circle v-if="lastChartPoint" :cx="lastChartPoint.x" :cy="lastChartPoint.y" r="3.5" />
            </svg>
            <p v-if="!chartSegments.length">A trend appears when the formula has values across the selected period.</p>
          </div>

          <div v-if="result.numerator || result.denominator" class="ratio-details">
            <div v-if="result.numerator">
              <span>Numerator</span>
              <strong data-testid="formula-preview-numerator">{{ result.numerator.label }} · {{ formatMetricValue(result.numerator.value) }}</strong>
            </div>
            <div v-if="result.denominator">
              <span>Denominator</span>
              <strong data-testid="formula-preview-denominator">{{ result.denominator.label }} · {{ formatMetricValue(result.denominator.value) }}</strong>
            </div>
          </div>
          <p class="null-note" data-testid="formula-missing-data">Missing inputs and division by zero display as —. A period with missing inputs is omitted from the trend; the current value and previous-period comparison update as the formula changes.</p>
        </aside>
      </div>

      <footer class="builder-footer">
        <button class="secondary-action" type="button" @click="emit('close')">Cancel</button>
        <button
          class="primary-action"
          type="button"
          data-testid="formula-save"
          :disabled="Boolean(formulaError) || !expression.trim() || !label.trim()"
          @click="saveFormula"
        >
          Save derived metric
        </button>
      </footer>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { evaluateFormula } from './formula'

export interface FormulaMetric {
  id: string
  label: string
  value: number | null
  sparkline: number[]
  unit: string
}

export type FormulaMetricFormat = 'number' | 'currency' | 'percent'

const props = defineProps<{ open: boolean; metrics: FormulaMetric[] }>()
const emit = defineEmits<{
  close: []
  save: [metric: { label: string; formula: string; format: FormulaMetricFormat }]
}>()

const search = ref('')
const expression = ref('')
const label = ref('New metric')
const format = ref<FormulaMetricFormat>('number')
const expressionInput = ref<HTMLTextAreaElement | null>(null)
const selectionStart = ref(0)
const selectionEnd = ref(0)
const operators = [
  { label: '+', value: ' + ', testId: 'add' },
  { label: '−', value: ' - ', testId: 'subtract' },
  { label: '×', value: ' * ', testId: 'multiply' },
  { label: '÷', value: ' / ', testId: 'divide' },
  { label: '(', value: '(', testId: 'open-paren' },
  { label: ')', value: ')', testId: 'close-paren' }
]

watch(() => props.open, (open) => {
  if (!open) return
  search.value = ''
  expression.value = ''
  label.value = 'New metric'
  format.value = 'number'
  selectionStart.value = 0
  selectionEnd.value = 0
})

const filteredMetrics = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  return props.metrics.filter(metric => !query || `${metric.label} ${metric.id}`.toLocaleLowerCase().includes(query))
})
const readableFormula = computed(() => expression.value.replace(/\{([^}]+)\}/g, (reference, id: string) => {
  const metric = props.metrics.find(item => item.id === id.trim())
  return metric?.label ?? reference
}))
const result = computed(() => evaluateFormula(expression.value, props.metrics))
const formulaError = computed(() => result.value.error ?? '')
const hasValue = computed(() => result.value.value !== null && Number.isFinite(result.value.value))
const resultUnit = computed(() => {
  const metricIds = result.value.dependencies
  if (metricIds.length === 1) return props.metrics.find(metric => metric.id === metricIds[0])?.unit ?? ''
  return ''
})
const formattedValue = computed(() => {
  const value = result.value.value
  if (value === null || !Number.isFinite(value)) return '—'
  if (format.value === 'currency') return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
  if (format.value === 'percent') return value.toLocaleString('en-US', { style: 'percent', maximumFractionDigits: 2 })
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
})
const comparisonLabel = computed(() => result.value.previousValue === null
  ? 'No previous-period value'
  : `vs. previous period (${formatValue(result.value.previousValue)})`)
const chartValues = computed<Array<number | null>>(() => result.value.sparkline ?? [])
const chartSegments = computed(() => {
  const finite = chartValues.value.filter((value): value is number => value !== null && Number.isFinite(value))
  if (finite.length < 2) return []
  const min = Math.min(...finite)
  const max = Math.max(...finite)
  const spread = max - min || Math.max(Math.abs(max) * 0.1, 1)
  const points = chartValues.value.map((value, index) => value === null || !Number.isFinite(value)
    ? null
    : { x: 8 + (chartValues.value.length < 2 ? 0 : index * 304 / (chartValues.value.length - 1)), y: 98 - ((value - min) / spread) * 80 })
  const segments: string[] = []
  let active: string[] = []
  for (const point of points) {
    if (!point) {
      if (active.length > 1) segments.push(active.join(' '))
      active = []
      continue
    }
    active.push(`${active.length === 0 ? 'M' : 'L'} ${point.x.toFixed(1)} ${point.y.toFixed(1)}`)
  }
  if (active.length > 1) segments.push(active.join(' '))
  return segments
})
const lastChartPoint = computed(() => {
  const values = chartValues.value.filter((value): value is number => value !== null && Number.isFinite(value))
  if (!values.length) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const spread = max - min || Math.max(Math.abs(max) * 0.1, 1)
  let lastIndex = -1
  for (let index = chartValues.value.length - 1; index >= 0; index -= 1) {
    const value = chartValues.value[index]
    if (value !== null && value !== undefined && Number.isFinite(value)) {
      lastIndex = index
      break
    }
  }
  const value = chartValues.value[lastIndex]
  if (lastIndex < 0 || value === null || value === undefined) return null
  return { x: 8 + (chartValues.value.length < 2 ? 0 : lastIndex * 304 / (chartValues.value.length - 1)), y: 98 - ((value - min) / spread) * 80 }
})

function formatMetricValue(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function formatValue(value: number): string {
  if (format.value === 'currency') return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 })
  if (format.value === 'percent') return value.toLocaleString('en-US', { style: 'percent', maximumFractionDigits: 2 })
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function updateExpressionSelection(): void {
  selectionStart.value = expressionInput.value?.selectionStart ?? expression.value.length
  selectionEnd.value = expressionInput.value?.selectionEnd ?? selectionStart.value
}

function insertMetric(metricId: string): void {
  insertText(`{${metricId}}`)
}

function insertOperator(value: string): void {
  const insertion = value === 'percent(, )' ? 'percent(, )' : value
  insertText(insertion, value === 'percent(, )' ? 'percent('.length : undefined)
}

function insertText(value: string, cursorOffset = value.length): void {
  const start = selectionStart.value
  const end = selectionEnd.value
  expression.value = `${expression.value.slice(0, start)}${value}${expression.value.slice(end)}`
  const nextPosition = start + cursorOffset
  selectionStart.value = nextPosition
  selectionEnd.value = nextPosition
  requestAnimationFrame(() => {
    expressionInput.value?.focus()
    expressionInput.value?.setSelectionRange(nextPosition, nextPosition)
  })
}

function saveFormula(): void {
  if (formulaError.value || !expression.value.trim() || !label.value.trim()) return
  emit('save', { label: label.value.trim(), formula: expression.value.trim(), format: format.value })
}
</script>

<style scoped>
.formula-overlay {
  position: fixed;
  inset: 0;
  z-index: 120;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(2, 10, 20, .72);
  backdrop-filter: blur(8px);
}

.formula-dialog {
  width: min(1040px, 100%);
  max-height: min(92vh, 900px);
  overflow: auto;
  color: var(--text-primary);
  background: var(--bg-panel-elevated);
  border: 1px solid var(--border-strong);
  border-radius: 18px;
  box-shadow: 0 30px 90px rgba(0, 0, 0, .45);
}

.builder-header,
.builder-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 24px;
}

.builder-header { border-bottom: 1px solid var(--border-panel); }
.builder-header h2,
.preview-heading h3 { margin: 3px 0 0; font-size: 19px; letter-spacing: -.02em; }
.builder-eyebrow { margin: 0; color: var(--accent-primary); font: 700 10px ui-monospace, SFMono-Regular, monospace; letter-spacing: .1em; text-transform: uppercase; }
.close-button { width: 34px; height: 34px; border: 1px solid var(--border-panel); border-radius: 9px; background: var(--bg-subtle); color: var(--text-secondary); font-size: 22px; line-height: 1; cursor: pointer; }

.builder-content {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(320px, .9fr);
  gap: 22px;
  padding: 22px 24px;
}

.formula-workspace,
.formula-preview { min-width: 0; }
.field-heading { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 7px; color: var(--text-primary); font-size: 12px; font-weight: 700; }
.field-heading span { color: var(--text-muted); font-size: 10px; font-weight: 500; }
.builder-input { width: 100%; min-height: 37px; padding: 9px 11px; border: 1px solid var(--border-panel); border-radius: 8px; outline: none; background: var(--bg-subtle); color: var(--text-primary); font: inherit; font-size: 12px; }
.builder-input:focus { border-color: var(--accent-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent-primary) 16%, transparent); }

.metric-picker { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; max-height: 150px; overflow: auto; margin: 8px 0 18px; }
.metric-option { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; min-width: 0; padding: 9px 10px; border: 1px solid var(--border-panel); border-radius: 8px; background: var(--bg-subtle); color: var(--text-primary); text-align: left; cursor: pointer; }
.metric-option:hover { border-color: var(--accent-primary); }
.metric-option span { max-width: 100%; overflow: hidden; color: var(--text-primary); font-size: 11px; font-weight: 700; text-overflow: ellipsis; white-space: nowrap; }
.metric-option small { color: var(--text-muted); font-size: 10px; }
.empty-search { grid-column: 1 / -1; margin: 5px 0; color: var(--text-muted); font-size: 11px; }
.expression-heading { margin-top: 0; }
.expression-input { min-height: 90px; resize: vertical; color: var(--accent-primary); font: 12px/1.6 ui-monospace, SFMono-Regular, monospace; }
.formula-readable { display: grid; gap: 4px; margin: 7px 0 0; padding: 8px 10px; border-left: 2px solid color-mix(in srgb, var(--accent-primary) 55%, transparent); background: color-mix(in srgb, var(--accent-primary) 5%, transparent); }
.formula-readable span { color: var(--text-muted); font-size: 9px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; }
.formula-readable strong { overflow-wrap: anywhere; color: var(--text-secondary); font: 11px/1.45 ui-monospace, SFMono-Regular, monospace; }
.operator-row { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.operator-row button { min-width: 34px; padding: 6px 10px; border: 1px solid var(--border-panel); border-radius: 7px; background: var(--bg-subtle); color: var(--text-primary); font-size: 12px; font-weight: 700; cursor: pointer; }
.operator-row button:hover { border-color: var(--accent-primary); color: var(--accent-primary); }
.operator-row .percent-operator { padding-inline: 12px; color: var(--accent-primary); }
.formula-error { margin: 8px 0 0; color: var(--accent-danger, #f87171); font-size: 11px; }
.save-fields { display: grid; grid-template-columns: minmax(0, 1fr) 190px; gap: 12px; margin-top: 18px; }
.form-field { display: grid; gap: 6px; }
.form-field label { color: var(--text-secondary); font-size: 11px; font-weight: 700; }
.field-help { color: var(--text-muted); font-size: 9px; line-height: 1.4; }

.formula-preview { display: flex; flex-direction: column; min-height: 390px; padding: 17px; border: 1px solid var(--border-panel); border-radius: 13px; background: var(--bg-subtle); }
.preview-heading { display: flex; justify-content: space-between; gap: 10px; }
.preview-heading h3 { font-size: 14px; }
.preview-formula { max-width: 350px; margin: 5px 0 0; overflow: hidden; color: var(--text-muted); font: 9px/1.4 ui-monospace, SFMono-Regular, monospace; text-overflow: ellipsis; white-space: nowrap; }
.preview-period { align-self: flex-start; padding: 5px 8px; border: 1px solid var(--border-panel); border-radius: 20px; color: var(--text-muted); font-size: 9px; white-space: nowrap; }
.preview-value-row { display: flex; align-items: baseline; gap: 8px; margin-top: 20px; }
.preview-value { color: var(--text-primary); font-size: 35px; letter-spacing: -.05em; font-variant-numeric: tabular-nums; }
.preview-unit { color: var(--text-muted); font-size: 11px; }
.comparison-line { display: flex; align-items: center; gap: 7px; margin-top: 5px; color: var(--accent-success, #34d399); font-size: 10px; }
.comparison-line.is-neutral { color: var(--text-muted); }
.comparison-line span { color: var(--text-muted); }
.chart-preview { position: relative; margin-top: 14px; }
.chart-preview svg { display: block; width: 100%; height: 115px; overflow: visible; }
.chart-preview line { stroke: var(--grid-line); stroke-width: 1; }
.chart-preview path { fill: none; stroke: var(--accent-primary); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.chart-preview circle { fill: var(--accent-primary); stroke: var(--bg-subtle); stroke-width: 2; }
.chart-preview p { position: absolute; inset: 28px 20px auto; margin: 0; color: var(--text-muted); font-size: 10px; text-align: center; }
.ratio-details { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 8px; }
.ratio-details div { display: grid; gap: 4px; min-width: 0; padding: 9px; border: 1px solid var(--border-panel); border-radius: 8px; }
.ratio-details span { color: var(--text-muted); font-size: 9px; text-transform: uppercase; letter-spacing: .08em; }
.ratio-details strong { overflow: hidden; color: var(--text-secondary); font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.null-note { margin: auto 0 0; padding-top: 14px; color: var(--text-muted); font-size: 10px; line-height: 1.5; }

.builder-footer { justify-content: flex-end; border-top: 1px solid var(--border-panel); }
.builder-footer button { padding: 9px 14px; border-radius: 8px; font-size: 11px; font-weight: 700; cursor: pointer; }
.secondary-action { border: 1px solid var(--border-panel); background: var(--bg-subtle); color: var(--text-secondary); }
.primary-action { border: 1px solid var(--accent-primary); background: var(--accent-primary); color: #06111f; }
.primary-action:disabled { opacity: .45; cursor: not-allowed; }

@media (max-width: 760px) {
  .formula-overlay { padding: 10px; }
  .builder-content { grid-template-columns: 1fr; padding: 16px; }
  .builder-header,
  .builder-footer { padding: 15px 16px; }
  .formula-preview { min-height: 340px; }
}
</style>
