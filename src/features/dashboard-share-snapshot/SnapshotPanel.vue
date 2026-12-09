<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  createDashboardShareSnapshot,
  duplicateDashboardShareSnapshot,
  serializeDashboardShareSnapshot,
  type DashboardShareSnapshot,
  type DashboardShareSnapshotDraft
} from './snapshot'

const props = defineProps<{
  draft: DashboardShareSnapshotDraft
  snapshots: DashboardShareSnapshot[]
}>()

const emit = defineEmits<{
  publish: [snapshot: DashboardShareSnapshot]
  update: [snapshot: DashboardShareSnapshot]
  duplicate: [snapshot: DashboardShareSnapshot]
  revoke: [id: string]
  'copy-link': [snapshot: DashboardShareSnapshot]
  close: []
}>()

const selectedId = ref('')
const linkInput = ref<HTMLInputElement>()
const copyMessage = ref('')

const selectedSnapshot = computed(() =>
  props.snapshots.find(snapshot => snapshot.id === selectedId.value) ?? props.snapshots[0] ?? null
)
const shareUrl = computed(() => selectedSnapshot.value ? makeShareUrl(selectedSnapshot.value) : '')
const metricNames = computed(() => {
  if (!selectedSnapshot.value) return []
  const selected = new Set(selectedSnapshot.value.filters.selectedMetricIds)
  return selectedSnapshot.value.dataset.kpis.filter(metric => selected.has(metric.id)).map(metric => metric.label)
})
const eventCount = computed(() => selectedSnapshot.value?.dataset.businessEvents?.events.length ?? 0)

function publish(): void {
  if (!props.draft.dataset.kpis.length) return
  const snapshot = createDashboardShareSnapshot(props.draft)
  selectedId.value = snapshot.id
  copyMessage.value = ''
  emit('publish', snapshot)
}

function update(): void {
  const current = selectedSnapshot.value
  if (!current) return
  const snapshot = createDashboardShareSnapshot({ ...props.draft, title: current.title }, { id: current.id })
  copyMessage.value = ''
  emit('update', snapshot)
}

function duplicate(): void {
  const current = selectedSnapshot.value
  if (!current) return
  const snapshot = duplicateDashboardShareSnapshot(current)
  selectedId.value = snapshot.id
  copyMessage.value = ''
  emit('duplicate', snapshot)
}

function revoke(): void {
  const current = selectedSnapshot.value
  if (!current) return
  emit('revoke', current.id)
  selectedId.value = props.snapshots.find(snapshot => snapshot.id !== current.id)?.id ?? ''
  copyMessage.value = ''
}

async function copyLink(): Promise<void> {
  const current = selectedSnapshot.value
  if (!current) return
  let copied = false
  try {
    await navigator.clipboard.writeText(shareUrl.value)
    copied = true
  } catch {
    try {
      linkInput.value?.focus()
      linkInput.value?.select()
      copied = document.execCommand('copy')
    } catch {
      copied = false
    }
  }
  copyMessage.value = copied ? '分享链接已复制。' : '自动复制失败，请手动复制已选中的链接。'
  if (copied) emit('copy-link', current)
}

function makeShareUrl(snapshot: DashboardShareSnapshot): string {
  if (typeof window === 'undefined') return serializeDashboardShareSnapshot(snapshot)
  const base = window.location.href.split('#')[0]
  return `${base}${serializeDashboardShareSnapshot(snapshot)}`
}

function formatTime(value: string): string {
  return new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}
</script>

<template>
  <section class="snapshot-panel" aria-labelledby="snapshot-panel-title" data-testid="dashboard-snapshot-panel">
    <header class="panel-heading">
      <div>
        <p class="eyebrow">MetricDeck · 只读分享</p>
        <h2 id="snapshot-panel-title">仪表盘分享快照</h2>
        <p class="intro">发布当前筛选、指标、业务事件和图表布局，接收者可直接查看快照。</p>
      </div>
      <button type="button" class="icon-button" aria-label="关闭分享快照面板" @click="emit('close')">×</button>
    </header>

    <div class="create-row">
      <div>
        <strong>{{ draft.dataset.title }}</strong>
        <span>{{ draft.dateRange }} · {{ draft.dataset.kpis.length }} 项指标</span>
      </div>
      <button
        type="button"
        class="primary-button"
        data-testid="dashboard-snapshot-create"
        :disabled="!draft.dataset.kpis.length"
        @click="publish"
      >发布当前快照</button>
    </div>

    <p v-if="!snapshots.length" class="empty-state">发布后，快照会保存在此浏览器，并生成可复制的只读分享链接。</p>

    <template v-else-if="selectedSnapshot">
      <label class="field-label" for="dashboard-snapshot-select">已发布快照</label>
      <select id="dashboard-snapshot-select" v-model="selectedId" class="snapshot-select">
        <option v-for="snapshot in snapshots" :key="snapshot.id" :value="snapshot.id">
          {{ snapshot.title }} · {{ formatTime(snapshot.generatedAt) }}
        </option>
      </select>

      <div class="snapshot-details" aria-live="polite">
        <div><span>数据范围</span><strong>{{ selectedSnapshot.dateRange }}</strong></div>
        <div><span>快照生成时间</span><strong>{{ formatTime(selectedSnapshot.generatedAt) }}</strong></div>
        <div><span>指标</span><strong>{{ metricNames.join('、') || '未选择指标' }}</strong></div>
        <div><span>业务事件</span><strong>{{ eventCount }} 个标记</strong></div>
      </div>

      <label class="field-label" for="dashboard-snapshot-link">只读分享链接</label>
      <div class="link-row">
        <input
          id="dashboard-snapshot-link"
          ref="linkInput"
          data-testid="dashboard-snapshot-link"
          type="text"
          :value="shareUrl"
          readonly
          @focus="$event.target instanceof HTMLInputElement && $event.target.select()"
        />
        <button type="button" class="secondary-button" data-testid="dashboard-snapshot-copy-link" @click="copyLink">复制链接</button>
      </div>
      <p v-if="copyMessage" class="copy-message" role="status">{{ copyMessage }}</p>

      <div class="manage-actions">
        <button type="button" class="secondary-button" data-testid="dashboard-snapshot-update" @click="update">用当前仪表盘更新</button>
        <button type="button" class="secondary-button" data-testid="dashboard-snapshot-duplicate" @click="duplicate">复制快照</button>
        <button type="button" class="revoke-button" data-testid="dashboard-snapshot-revoke" @click="revoke">撤销快照</button>
      </div>
      <p class="revoke-note">撤销会删除此浏览器保存的快照，并阻止此浏览器打开对应链接；已复制到其他浏览器的自包含链接仍可查看。</p>
    </template>
  </section>
</template>

<style scoped>
.snapshot-panel { display: grid; gap: 13px; padding: 18px; border: 1px solid var(--border-panel, #263b54); border-radius: 12px; background: var(--bg-panel, #0c1728); color: var(--text-primary, #f8fafc); }
.panel-heading,.create-row,.link-row,.manage-actions { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.panel-heading { align-items: flex-start; }
.eyebrow { margin: 0 0 5px; color: var(--accent-primary, #22d3ee); font-size: 10px; font-weight: 750; letter-spacing: .08em; text-transform: uppercase; }
h2 { margin: 0; font-size: 17px; }
.intro,.empty-state,.revoke-note { margin: 6px 0 0; color: var(--text-secondary, #94a3b8); font-size: 11px; line-height: 1.5; }
.icon-button { flex: 0 0 auto; width: 30px; height: 30px; border: 1px solid var(--border-panel, #263b54); border-radius: 8px; background: transparent; color: inherit; font-size: 21px; cursor: pointer; }
.create-row { padding: 11px; border-radius: 9px; background: var(--bg-subtle, #111f33); }
.create-row > div { display: grid; gap: 4px; min-width: 0; }
.create-row strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.create-row span,.snapshot-details span { color: var(--text-secondary, #94a3b8); font-size: 10px; }
.primary-button,.secondary-button,.revoke-button { min-height: 34px; padding: 7px 10px; border: 1px solid var(--border-panel, #31445e); border-radius: 8px; background: var(--bg-subtle, #111f33); color: var(--text-primary, #f8fafc); font: inherit; font-size: 11px; font-weight: 650; cursor: pointer; }
.primary-button { flex: 0 0 auto; border-color: transparent; background: var(--accent-primary, #22d3ee); color: #06121d; }
.primary-button:disabled { opacity: .45; cursor: not-allowed; }
.revoke-button { border-color: #7f3b45; color: #fda4af; }
.field-label { display: block; margin-bottom: -8px; color: var(--text-secondary, #94a3b8); font-size: 10px; font-weight: 700; }
.snapshot-select,.link-row input { min-width: 0; border: 1px solid var(--border-panel, #31445e); border-radius: 8px; background: var(--bg-subtle, #111f33); color: var(--text-primary, #f8fafc); font: inherit; font-size: 11px; }
.snapshot-select { width: 100%; padding: 9px; }
.snapshot-details { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 8px; padding: 10px; border-radius: 9px; background: var(--bg-subtle, #111f33); }
.snapshot-details div { display: grid; gap: 4px; min-width: 0; }
.snapshot-details strong { overflow-wrap: anywhere; font-size: 11px; font-weight: 650; }
.link-row input { flex: 1 1 auto; width: 100%; padding: 9px; }
.copy-message { margin: -7px 0 0; color: var(--accent-primary, #22d3ee); font-size: 10px; }
.manage-actions { justify-content: flex-start; flex-wrap: wrap; }
.revoke-note { margin-top: -8px; font-size: 10px; }
@media (max-width: 560px) {
  .snapshot-panel { padding: 13px; }
  .create-row,.link-row { align-items: stretch; flex-direction: column; }
  .create-row { align-items: flex-start; }
  .snapshot-details { grid-template-columns: 1fr; }
}
</style>
