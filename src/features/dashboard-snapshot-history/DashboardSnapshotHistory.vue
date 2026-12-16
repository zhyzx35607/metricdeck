<script setup lang="ts">
import { computed, ref } from 'vue'
import type { DashboardShareSnapshot } from '../dashboard-share-snapshot/snapshot'
import type { DashboardSnapshotMetricChange, DashboardSnapshotMetricChangeStatus } from './history'

const props = defineProps<{
  snapshots: DashboardShareSnapshot[]
  changes: DashboardSnapshotMetricChange[]
  comparisonTitle: string
  hasBaseline: boolean
  busy?: boolean
  message?: string
}>()

const emit = defineEmits<{
  close: []
  save: []
  delete: [id: string]
}>()

type StatusFilter = 'all' | DashboardSnapshotMetricChangeStatus

const statusFilter = ref<StatusFilter>('all')
const metricQuery = ref('')

const filteredChanges = computed(() => {
  const query = metricQuery.value.trim().toLocaleLowerCase()
  return props.changes.filter(change => {
    const matchesStatus = statusFilter.value === 'all' || change.status === statusFilter.value
    const matchesMetric = !query || change.metricId.toLocaleLowerCase().includes(query) || change.label.toLocaleLowerCase().includes(query)
    return matchesStatus && matchesMetric
  })
})

function formatDate(value: string): string {
  const date = new Date(value)
  if (!Number.isFinite(date.getTime())) return value
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(date)
}

function formatValue(value: number | null, unit: string): string {
  if (value === null) return '暂无数据'
  return `${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)}${unit ? ` ${unit}` : ''}`
}

function formatDelta(change: DashboardSnapshotMetricChange): string {
  if (change.delta === null) return '无法计算'
  const sign = change.delta > 0 ? '+' : ''
  return `${sign}${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(change.delta)}${change.unit ? ` ${change.unit}` : ''}`
}

function formatPercent(value: number | null): string {
  if (value === null) return '—'
  const sign = value > 0 ? '+' : ''
  return `${sign}${new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 }).format(value)}%`
}

function statusLabel(status: DashboardSnapshotMetricChangeStatus): string {
  return {
    added: '新增',
    removed: '移除',
    unchanged: '无变化',
    changed: '有变化'
  }[status]
}

function directionLabel(change: DashboardSnapshotMetricChange): string {
  if (change.status === 'added') return '新增'
  if (change.status === 'removed') return '移除'
  if (change.delta === null || change.delta === 0) return '无变化'
  return change.delta > 0 ? '增加' : '减少'
}
</script>

<template>
  <section class="snapshot-history-panel" aria-labelledby="dashboard-snapshot-history-title" data-testid="dashboard-snapshot-history-panel">
    <header class="snapshot-history-heading">
      <div>
        <p class="snapshot-history-eyebrow">MetricDeck · 本机记录</p>
        <h2 id="dashboard-snapshot-history-title">快照历史与指标对比</h2>
        <p class="snapshot-history-intro">快照仅保存在当前浏览器，可用于回看保存时的指标值。</p>
      </div>
      <button type="button" class="snapshot-history-close" aria-label="关闭快照历史" data-testid="dashboard-snapshot-history-close" @click="emit('close')">×</button>
    </header>

    <div class="snapshot-history-actions">
      <div>
        <strong>保存当前仪表盘</strong>
        <span>保留当前指标、筛选和布局，作为下一次复盘的基线。</span>
      </div>
      <button type="button" class="snapshot-history-primary" data-testid="dashboard-snapshot-history-save" :disabled="busy" @click="emit('save')">
        {{ busy ? '正在保存…' : '保存快照' }}
      </button>
    </div>

    <p v-if="message" class="snapshot-history-message" role="status">{{ message }}</p>

    <div v-if="!snapshots.length" class="snapshot-history-empty" data-testid="dashboard-snapshot-history-empty">
      <strong>还没有本地快照</strong>
      <p>保存首个快照后，这里会显示指标变化。首次快照会作为后续对比的基线。</p>
      <button type="button" class="snapshot-history-secondary" data-testid="dashboard-snapshot-history-empty-save" :disabled="busy" @click="emit('save')">保存首个快照</button>
    </div>

    <template v-else>
      <section class="snapshot-history-list" aria-labelledby="snapshot-history-list-title">
        <div class="snapshot-history-section-heading">
          <h3 id="snapshot-history-list-title">已保存快照</h3>
          <span>{{ snapshots.length }} 条</span>
        </div>
        <ul>
          <li v-for="(snapshot, index) in snapshots" :key="snapshot.id" :data-testid="`dashboard-snapshot-history-item-${snapshot.id}`">
            <div>
              <strong>{{ index === 0 ? '最近保存' : '历史快照' }} · {{ snapshot.title }}</strong>
              <span>{{ formatDate(snapshot.generatedAt) }} · {{ snapshot.dataset.kpis.length }} 项指标</span>
            </div>
            <button type="button" class="snapshot-history-delete" :disabled="busy" :aria-label="`删除 ${snapshot.title}`" @click="emit('delete', snapshot.id)">删除</button>
          </li>
        </ul>
      </section>

      <section class="snapshot-history-comparison" aria-labelledby="snapshot-history-comparison-title">
        <div class="snapshot-history-section-heading">
          <div>
            <h3 id="snapshot-history-comparison-title">{{ comparisonTitle || '等待对比' }}</h3>
            <span v-if="hasBaseline">按指标 ID 合并当前值与基线值</span>
          </div>
          <span v-if="hasBaseline">{{ filteredChanges.length }} / {{ changes.length }} 项</span>
        </div>

        <div v-if="!hasBaseline" class="snapshot-history-no-baseline" data-testid="dashboard-snapshot-history-no-baseline">
          <strong>首次快照，无历史基线</strong>
          <p>再保存一次快照后，即可查看增加、减少和无变化的指标。</p>
        </div>

        <template v-else>
          <div class="snapshot-history-filters" data-testid="dashboard-snapshot-history-filters">
            <label>指标 ID 或名称<input v-model="metricQuery" type="search" placeholder="例如 requests" data-testid="dashboard-snapshot-history-metric-filter" /></label>
            <label>变化状态<select v-model="statusFilter" data-testid="dashboard-snapshot-history-status-filter">
              <option value="all">全部状态</option>
              <option value="changed">有变化</option>
              <option value="added">新增</option>
              <option value="removed">移除</option>
              <option value="unchanged">无变化</option>
            </select></label>
          </div>

          <div v-if="!filteredChanges.length" class="snapshot-history-no-results" data-testid="dashboard-snapshot-history-no-results">没有符合筛选条件的指标。</div>
          <div v-else class="snapshot-history-table-wrap">
            <table class="snapshot-history-table">
              <thead>
                <tr><th>指标</th><th>状态</th><th>上次</th><th>本次</th><th>变化</th><th>变化比例</th></tr>
              </thead>
              <tbody>
                <tr v-for="change in filteredChanges" :key="change.metricId" :data-testid="`dashboard-snapshot-history-row-${change.metricId}`" :class="`is-${change.status}`">
                  <th scope="row"><span>{{ change.label }}</span><small>{{ change.metricId }}</small></th>
                  <td><span class="snapshot-history-status" :class="`is-${change.status}`">{{ directionLabel(change) }}<small>{{ statusLabel(change.status) }}</small></span></td>
                  <td>{{ formatValue(change.previousValue, change.unit) }}</td>
                  <td>{{ formatValue(change.currentValue, change.unit) }}</td>
                  <td>{{ formatDelta(change) }}</td>
                  <td>{{ formatPercent(change.percentChange) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </template>
      </section>
    </template>
  </section>
</template>

<style scoped>
.snapshot-history-panel { display: grid; gap: 14px; min-width: min(880px, calc(100vw - 40px)); max-width: 980px; padding: 20px; color: var(--text-primary, #f8fafc); }
.snapshot-history-heading,.snapshot-history-actions,.snapshot-history-section-heading { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
.snapshot-history-eyebrow { margin: 0 0 5px; color: var(--accent-primary, #22d3ee); font: 700 10px ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; }
.snapshot-history-heading h2 { margin: 0; font-size: 18px; }
.snapshot-history-intro,.snapshot-history-empty p,.snapshot-history-no-baseline p { margin: 5px 0 0; color: var(--text-secondary, #94a3b8); font-size: 11px; line-height: 1.5; }
.snapshot-history-close { width: 30px; height: 30px; border: 1px solid var(--border-panel, #263b54); border-radius: 8px; background: transparent; color: inherit; font-size: 21px; cursor: pointer; }
.snapshot-history-actions { align-items: center; padding: 12px; border: 1px solid var(--border-panel, #263b54); border-radius: 10px; background: var(--bg-subtle, #111f33); }
.snapshot-history-actions > div { display: grid; gap: 4px; }
.snapshot-history-actions strong { font-size: 12px; }
.snapshot-history-actions span,.snapshot-history-section-heading > span,.snapshot-history-section-heading div > span { color: var(--text-secondary, #94a3b8); font-size: 10px; }
.snapshot-history-primary,.snapshot-history-secondary,.snapshot-history-delete { min-height: 32px; padding: 6px 10px; border: 1px solid var(--border-panel, #31445e); border-radius: 7px; background: var(--bg-subtle, #111f33); color: var(--text-primary, #f8fafc); font: inherit; font-size: 11px; font-weight: 650; cursor: pointer; }
.snapshot-history-primary { border-color: transparent; background: var(--accent-primary, #22d3ee); color: #06121d; }
.snapshot-history-primary:disabled,.snapshot-history-secondary:disabled,.snapshot-history-delete:disabled { opacity: .5; cursor: default; }
.snapshot-history-message { margin: -5px 0 0; color: var(--accent-primary, #22d3ee); font-size: 11px; }
.snapshot-history-empty,.snapshot-history-no-baseline,.snapshot-history-no-results { padding: 16px; border: 1px dashed var(--border-panel, #31445e); border-radius: 9px; background: var(--bg-subtle, #111f33); }
.snapshot-history-empty strong,.snapshot-history-no-baseline strong { font-size: 12px; }
.snapshot-history-empty .snapshot-history-secondary { margin-top: 12px; }
.snapshot-history-list,.snapshot-history-comparison { display: grid; gap: 9px; }
.snapshot-history-section-heading { align-items: center; }
.snapshot-history-section-heading h3 { margin: 0; font-size: 13px; }
.snapshot-history-list ul { display: grid; gap: 6px; margin: 0; padding: 0; list-style: none; }
.snapshot-history-list li { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 10px; border: 1px solid var(--border-panel, #263b54); border-radius: 8px; background: var(--bg-subtle, #111f33); }
.snapshot-history-list li > div { display: grid; gap: 3px; min-width: 0; }
.snapshot-history-list li strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; }
.snapshot-history-list li span { color: var(--text-secondary, #94a3b8); font-size: 10px; }
.snapshot-history-delete { color: #fda4af; }
.snapshot-history-filters { display: grid; grid-template-columns: minmax(0,1fr) 170px; gap: 9px; }
.snapshot-history-filters label { display: grid; gap: 4px; color: var(--text-secondary, #94a3b8); font-size: 10px; }
.snapshot-history-filters input,.snapshot-history-filters select { min-width: 0; padding: 7px 8px; border: 1px solid var(--border-panel, #31445e); border-radius: 7px; background: var(--bg-subtle, #111f33); color: var(--text-primary, #f8fafc); font: inherit; font-size: 11px; }
.snapshot-history-table-wrap { overflow: auto; border: 1px solid var(--border-panel, #263b54); border-radius: 8px; }
.snapshot-history-table { width: 100%; min-width: 680px; border-collapse: collapse; font-size: 10px; font-variant-numeric: tabular-nums; }
.snapshot-history-table th,.snapshot-history-table td { padding: 8px 9px; border-bottom: 1px solid var(--grid-line, #1e3048); text-align: left; white-space: nowrap; }
.snapshot-history-table thead th { color: var(--text-secondary, #94a3b8); font-size: 9px; font-weight: 700; }
.snapshot-history-table tbody tr:last-child th,.snapshot-history-table tbody tr:last-child td { border-bottom: 0; }
.snapshot-history-table tbody th { display: grid; gap: 3px; font-weight: 650; }
.snapshot-history-table tbody th small,.snapshot-history-status small { color: var(--text-secondary, #94a3b8); font-size: 9px; font-weight: 400; }
.snapshot-history-status { display: grid; gap: 2px; color: var(--text-primary, #f8fafc); font-weight: 700; }
.snapshot-history-status.is-added,.snapshot-history-status.is-changed { color: var(--accent-success, #4ade80); }
.snapshot-history-status.is-removed { color: var(--accent-warning, #fbbf24); }
.snapshot-history-status.is-unchanged { color: var(--text-secondary, #94a3b8); }
@media (max-width: 680px) {
  .snapshot-history-panel { min-width: 0; padding: 14px; }
  .snapshot-history-actions { align-items: flex-start; flex-direction: column; }
  .snapshot-history-primary { width: 100%; }
  .snapshot-history-filters { grid-template-columns: 1fr; }
}
</style>
