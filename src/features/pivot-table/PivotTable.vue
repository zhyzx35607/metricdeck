<template>
  <section class="pivot-panel" aria-labelledby="pivot-title" data-testid="pivot-view">
    <header class="pivot-heading">
      <div>
        <p class="eyebrow">表格分析</p>
        <h2 id="pivot-title">透视表</h2>
        <p class="pivot-help">选择行列维度、数值字段和计算方式，结果会即时更新。平均值合计按筛选范围内的原始记录计算。</p>
      </div>
      <button type="button" class="pivot-close" aria-label="关闭透视表" @click="emit('close')">关闭</button>
    </header>

    <div class="pivot-controls" aria-label="透视表设置">
      <label class="pivot-field">
        <span>行</span>
        <select v-model="rowField" data-testid="pivot-row-dimension" @change="keepDimensionsDistinct('row')">
          <option v-for="field in table.headers" :key="field" :value="field">{{ field }}</option>
        </select>
      </label>
      <label class="pivot-field">
        <span>列</span>
        <select v-model="columnField" data-testid="pivot-column-dimension" @change="keepDimensionsDistinct('column')">
          <option v-for="field in table.headers" :key="field" :value="field">{{ field }}</option>
        </select>
      </label>
      <label class="pivot-field">
        <span>数值</span>
        <select v-model="measureField" data-testid="pivot-measure">
          <option v-for="field in measureFields" :key="field" :value="field">{{ field }}</option>
        </select>
      </label>
      <label class="pivot-field">
        <span>计算方式</span>
        <select v-model="aggregation" data-testid="pivot-aggregation">
          <option value="sum">求和</option>
          <option value="average">平均值</option>
          <option value="count">记录数</option>
        </select>
      </label>
      <label class="pivot-field">
        <span>筛选字段</span>
        <select v-model="filterField" data-testid="pivot-filter-field">
          <option value="">全部字段</option>
          <option v-for="field in table.headers" :key="field" :value="field">{{ field }}</option>
        </select>
      </label>
      <label v-if="filterField" class="pivot-field">
        <span>筛选值</span>
        <select v-model="filterValue" data-testid="pivot-filter-value">
          <option value="__all__">全部</option>
          <option v-for="value in filterValues" :key="encodeFilterValue(value)" :value="encodeFilterValue(value)">
            {{ value === '' ? '（空白）' : value }}
          </option>
        </select>
      </label>
    </div>

    <div class="pivot-save-row">
      <label class="pivot-save-field">
        <span>配置名称</span>
        <input v-model="configurationName" data-testid="pivot-save-name" maxlength="60" placeholder="例如：地区月度销售额" />
      </label>
      <button type="button" class="pivot-button" data-testid="pivot-save" :disabled="!configurationName.trim()" @click="saveConfiguration">保存配置</button>
      <label class="pivot-saved-field">
        <span>已保存配置</span>
        <select v-model="selectedConfigurationId" data-testid="pivot-saved-configs" :disabled="availableConfigurations.length === 0">
          <option value="">选择配置</option>
          <option v-for="configuration in availableConfigurations" :key="configuration.id" :value="configuration.id">{{ configuration.name }}</option>
        </select>
      </label>
      <button type="button" class="pivot-button" data-testid="pivot-load" :disabled="!selectedConfigurationId" @click="loadConfiguration">打开配置</button>
      <button type="button" class="pivot-export" data-testid="pivot-export" :disabled="!result" @click="exportCsv">导出当前透视表 CSV</button>
      <p v-if="configurationMessage" class="pivot-status" role="status">{{ configurationMessage }}</p>
    </div>

    <div class="pivot-summary" data-testid="pivot-filter-summary">
      当前筛选条件：{{ filterSummary }}
    </div>

    <div class="pivot-table-scroll">
      <table v-if="result" class="pivot-table" data-testid="pivot-table">
        <thead>
          <tr>
            <th scope="col">{{ rowField }} · {{ measureField }}（{{ aggregationLabel }}）</th>
            <th v-for="column in result.columnValues" :key="column" scope="col">{{ displayDimension(column) }}</th>
            <th scope="col">行合计</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in result.rowValues" :key="row">
            <th scope="row">{{ displayDimension(row) }}</th>
            <td v-for="column in result.columnValues" :key="column">{{ formatValue(result.cells[row]?.[column] ?? null) }}</td>
            <td class="pivot-total">{{ formatValue(result.rowTotals[row] ?? null) }}</td>
          </tr>
        </tbody>
        <tfoot>
          <tr data-testid="pivot-grand-total">
            <th scope="row">列合计</th>
            <td v-for="column in result.columnValues" :key="column" class="pivot-total">{{ formatValue(result.columnTotals[column] ?? null) }}</td>
            <td class="pivot-total pivot-grand">{{ formatValue(result.grandTotal) }}</td>
          </tr>
        </tfoot>
      </table>
      <p v-else class="pivot-empty">当前筛选范围没有记录。</p>
    </div>
    <p class="pivot-footnote">空维度显示为“（空白）”，没有记录的组合以“—”显示。{{ sourceName }} · {{ filteredRows.length }} / {{ table.rows.length }} 行</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { dateColumns, dateValue, numericColumns, type CsvRecord, type CsvTable } from '../csv-scorecards/data'
import { buildPivot, type PivotAggregation, type PivotResult } from './calculations'

interface PivotConfiguration {
  id: string
  name: string
  sourceName: string
  rowField: string
  columnField: string
  measureField: string
  aggregation: PivotAggregation
  filterField: string
  filterValue: string
}

const props = defineProps<{ table: CsvTable; sourceName: string }>()
const emit = defineEmits<{ close: [] }>()
const storageKey = 'metricdeck.pivot-table.v1'
const dimensions = props.table.headers
const measureFields = computed(() => {
  const numeric = numericColumns(props.table)
  return numeric.length ? numeric : props.table.headers
})
const defaultDimensions = dimensions.filter(field => !numericColumns(props.table).includes(field))
const rowField = ref(defaultDimensions[0] ?? dimensions[0] ?? '')
const columnField = ref(defaultDimensions.find(field => field !== rowField.value) ?? dimensions.find(field => field !== rowField.value) ?? rowField.value)
const measureField = ref(measureFields.value[0] ?? '')
const aggregation = ref<PivotAggregation>('sum')
const filterField = ref('')
const filterValue = ref('__all__')
const configurationName = ref('')
const selectedConfigurationId = ref('')
const configurations = ref<PivotConfiguration[]>([])
const configurationMessage = ref('')
const dateFieldSet = new Set(dateColumns(props.table))

const availableConfigurations = computed(() => configurations.value.filter(item => item.sourceName === props.sourceName))
const filterValues = computed(() => {
  if (!filterField.value) return []
  return [...new Set(props.table.rows.map(row => row[filterField.value] ?? ''))].sort((left, right) => left.localeCompare(right, 'zh-CN'))
})
const filteredRows = computed(() => props.table.rows.filter(row => {
  if (!filterField.value || filterValue.value === '__all__') return true
  const selected = decodeFilterValue(filterValue.value)
  return (row[filterField.value] ?? '') === selected
}))
const rowDomain = computed(() => {
  const sourceRows = filterField.value === rowField.value && filterValue.value !== '__all__'
    ? filteredRows.value
    : props.table.rows
  return [...new Set(sourceRows.map(row => normalizeDimension(row[rowField.value] ?? '', rowField.value)))]
})
const columnDomain = computed(() => {
  const sourceRows = filterField.value === columnField.value && filterValue.value !== '__all__'
    ? filteredRows.value
    : props.table.rows
  return [...new Set(sourceRows.map(row => normalizeDimension(row[columnField.value] ?? '', columnField.value)))]
})
const pivotRows = computed(() => filteredRows.value.map(row => ({
  ...row,
  [rowField.value]: normalizeDimension(row[rowField.value] ?? '', rowField.value),
  [columnField.value]: normalizeDimension(row[columnField.value] ?? '', columnField.value)
})))
const result = computed<PivotResult | null>(() => filteredRows.value.length
  ? buildPivot(pivotRows.value, rowField.value, columnField.value, measureField.value, aggregation.value, rowDomain.value, columnDomain.value)
  : null)
const filterSummary = computed(() => {
  if (!filterField.value || filterValue.value === '__all__') return `全部数据 · ${filteredRows.value.length} 行`
  const value = decodeFilterValue(filterValue.value)
  const label = value === '' ? '（空白）' : value
  return `${filterField.value} = ${label} · ${filteredRows.value.length} / ${props.table.rows.length} 行`
})
const aggregationLabel = computed(() => ({ sum: '求和', average: '平均值', count: '记录数' })[aggregation.value])

function normalizeDimension(value: string, field: string): string {
  if (!value || !dateFieldSet.has(field)) return value
  const date = dateValue(value)
  if (date === null) return value
  const parsed = new Date(date)
  return `${parsed.getUTCFullYear()}-${String(parsed.getUTCMonth() + 1).padStart(2, '0')}`
}

function displayDimension(value: string): string {
  return value === '' ? '（空白）' : value
}

function formatValue(value: number | null): string {
  return value === null ? '—' : new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

function keepDimensionsDistinct(changed: 'row' | 'column'): void {
  if (rowField.value !== columnField.value) return
  const replacement = dimensions.find(field => field !== (changed === 'row' ? rowField.value : columnField.value))
  if (!replacement) return
  if (changed === 'row') columnField.value = replacement
  else rowField.value = replacement
}

function encodeFilterValue(value: string): string {
  return value === '' ? '__blank__' : `__value__${value}`
}

function decodeFilterValue(value: string): string {
  return value === '__blank__' ? '' : value.slice('__value__'.length)
}

function loadConfigurations(): void {
  try {
    const saved = localStorage.getItem(storageKey)
    if (!saved) return
    const parsed = JSON.parse(saved) as PivotConfiguration[]
    if (Array.isArray(parsed)) configurations.value = parsed.filter(item =>
      typeof item.id === 'string' && typeof item.name === 'string' && typeof item.sourceName === 'string'
    )
  } catch {
    configurationMessage.value = '无法读取已保存的透视配置。'
  }
}

function persistConfigurations(): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(configurations.value))
    configurationMessage.value = '配置已保存在此设备。'
  } catch {
    configurationMessage.value = '无法在此设备保存配置。'
  }
}

function configurationSnapshot(name: string, id: string): PivotConfiguration {
  return {
    id,
    name,
    sourceName: props.sourceName,
    rowField: rowField.value,
    columnField: columnField.value,
    measureField: measureField.value,
    aggregation: aggregation.value,
    filterField: filterField.value,
    filterValue: filterValue.value
  }
}

function saveConfiguration(): void {
  const name = configurationName.value.trim()
  if (!name) return
  const existing = availableConfigurations.value.find(item => item.name === name)
  const id = existing?.id ?? crypto.randomUUID()
  configurations.value = [configurationSnapshot(name, id), ...configurations.value.filter(item => item.id !== id)]
  selectedConfigurationId.value = id
  persistConfigurations()
}

function loadConfiguration(): void {
  const configuration = availableConfigurations.value.find(item => item.id === selectedConfigurationId.value)
  if (!configuration) return
  if (!dimensions.includes(configuration.rowField) || !dimensions.includes(configuration.columnField) || !measureFields.value.includes(configuration.measureField)) {
    configurationMessage.value = '此配置使用的字段不在当前数据集中。'
    return
  }
  rowField.value = configuration.rowField
  columnField.value = configuration.columnField
  measureField.value = configuration.measureField
  aggregation.value = configuration.aggregation
  filterField.value = dimensions.includes(configuration.filterField) ? configuration.filterField : ''
  filterValue.value = configuration.filterValue
  configurationName.value = configuration.name
  configurationMessage.value = `已打开“${configuration.name}”。`
}

function csvCell(value: string | number | null): string {
  const text = value === null ? '' : String(value)
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function exportCsv(): void {
  if (!result.value) return
  const rows: Array<Array<string | number | null>> = [
    [`${rowField.value} · ${measureField.value}（${aggregationLabel.value}）`, ...result.value.columnValues, '行合计'],
    ...result.value.rowValues.map(row => [
      displayDimension(row),
      ...result.value!.columnValues.map(column => result.value!.cells[row]?.[column] ?? null),
      result.value!.rowTotals[row] ?? null
    ]),
    ['总计', ...result.value.columnValues.map(column => result.value!.columnTotals[column] ?? null), result.value.grandTotal]
  ]
  const csv = `\uFEFF${rows.map(row => row.map(csvCell).join(',')).join('\r\n')}`
  const blobUrl = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  const baseName = props.sourceName.replace(/\.csv$/i, '').trim() || '数据集'
  const filterName = filterField.value && filterValue.value !== '__all__'
    ? `-${filterField.value}-${decodeFilterValue(filterValue.value) || '空白'}`
    : ''
  link.href = blobUrl
  link.download = `${safeFilename(`${baseName}-透视表${filterName}`)}.csv`
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000)
}

function safeFilename(value: string): string {
  return value.replace(/[\\/:*?"<>|\s]+/g, '-').replace(/^-|-$/g, '') || '透视表'
}

onMounted(loadConfigurations)
</script>

<style scoped>
.pivot-panel {
  --pivot-panel: var(--bg-panel, rgba(13, 23, 42, 0.92));
  --pivot-raised: var(--bg-panel-elevated, #13203a);
  --pivot-border: var(--border-panel, rgba(56, 189, 248, 0.2));
  --pivot-text: var(--text-primary, #f8fafc);
  --pivot-soft: var(--text-secondary, #cbd5e1);
  --pivot-muted: var(--text-muted, #7c90ab);
  --pivot-accent: var(--accent-primary, #22d3ee);
  border: 1px solid var(--pivot-border);
  border-radius: 14px;
  padding: 18px;
  color: var(--pivot-text);
  background: var(--pivot-panel);
  box-shadow: var(--shadow-panel);
}
.pivot-heading {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 16px;
}
.eyebrow {
  margin: 0 0 4px;
  color: var(--pivot-accent);
  font-size: 10px;
  font-weight: 750;
  letter-spacing: 0.12em;
}
.pivot-heading h2 { margin: 0; font-size: 17px; }
.pivot-help {
  margin: 6px 0 0;
  color: var(--pivot-muted);
  font-size: 12px;
  line-height: 1.5;
}
.pivot-close,
.pivot-button,
.pivot-export {
  border: 1px solid var(--pivot-border);
  border-radius: 8px;
  padding: 8px 11px;
  color: var(--pivot-soft);
  background: var(--pivot-raised);
  font: inherit;
  font-size: 11px;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
}
.pivot-close:hover,
.pivot-button:hover {
  border-color: var(--pivot-accent);
  color: var(--pivot-accent);
}
.pivot-button:disabled,
.pivot-export:disabled {
  cursor: not-allowed;
  opacity: 0.45;
}
.pivot-export {
  border-color: transparent;
  color: #05121d;
  background: var(--pivot-accent);
}
.pivot-controls {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}
.pivot-field,
.pivot-save-field,
.pivot-saved-field {
  display: grid;
  gap: 6px;
  min-width: 0;
  color: var(--pivot-muted);
  font-size: 11px;
  font-weight: 650;
}
.pivot-field select,
.pivot-save-field input,
.pivot-saved-field select {
  width: 100%;
  min-width: 0;
  border: 1px solid var(--pivot-border);
  border-radius: 8px;
  padding: 9px 10px;
  color: var(--pivot-text);
  background: var(--pivot-raised);
  font: inherit;
  font-size: 12px;
}
.pivot-save-row {
  display: flex;
  align-items: end;
  flex-wrap: wrap;
  gap: 9px;
  padding: 12px 0;
  border-top: 1px solid var(--grid-line);
}
.pivot-save-field,
.pivot-saved-field { flex: 1 1 190px; }
.pivot-status {
  flex-basis: 100%;
  margin: 0;
  color: var(--pivot-muted);
  font-size: 11px;
}
.pivot-summary {
  margin: 4px 0 10px;
  color: var(--pivot-muted);
  font-size: 11px;
}
.pivot-table-scroll {
  overflow: auto;
  border: 1px solid var(--pivot-border);
  border-radius: 9px;
}
.pivot-table {
  width: 100%;
  min-width: 520px;
  border-collapse: collapse;
  text-align: right;
  font-size: 12px;
}
.pivot-table th,
.pivot-table td {
  padding: 10px 12px;
  border-bottom: 1px solid var(--grid-line);
}
.pivot-table thead th {
  color: var(--pivot-accent);
  background: var(--pivot-raised);
}
.pivot-table th:first-child,
.pivot-table tbody th { text-align: left; }
.pivot-table tbody th,
.pivot-table tfoot th {
  color: var(--pivot-soft);
  font-weight: 650;
}
.pivot-table td {
  color: var(--pivot-soft);
  font-variant-numeric: tabular-nums;
}
.pivot-total {
  color: var(--pivot-accent) !important;
  font-weight: 700;
}
.pivot-grand { background: var(--pivot-raised); }
.pivot-table tfoot th,
.pivot-table tfoot td { border-bottom: 0; }
.pivot-empty {
  margin: 22px 0;
  color: var(--pivot-muted);
  text-align: center;
  font-size: 12px;
}
.pivot-footnote {
  margin: 10px 0 0;
  color: var(--pivot-muted);
  font-size: 10px;
}
@media (max-width: 680px) {
  .pivot-panel { padding: 14px; }
  .pivot-save-row { align-items: stretch; }
  .pivot-save-row > button { flex: 1 1 auto; }
}
</style>
