<template>
  <section class="deck-panel alert-panel" data-testid="alert-feed-ticker">
    <header class="panel-header">
      <div>
        <h3 class="panel-title">{{ title }}</h3>
        <p class="panel-subtitle">{{ filteredAlerts.length }} 条提醒符合当前筛选条件</p>
      </div>

      <div class="filter-tabs" role="tablist" aria-label="提醒级别筛选">
        <button
          v-for="tab in filterOptions"
          :key="tab.value"
          type="button"
          class="filter-btn"
          :class="{ 'is-active': activeFilter === tab.value }"
          :data-testid="`alert-filter-${tab.value}`"
          @click="activeFilter = tab.value"
        >
          {{ tab.label }}
          <span class="tab-count">{{ countBySeverity(tab.value) }}</span>
        </button>
      </div>
    </header>

    <ul class="alert-list" role="list">
      <li
        v-for="item in filteredAlerts"
        :key="item.id"
        class="alert-row"
        :class="`sev-${item.severity}`"
        data-testid="alert-row-item"
      >
        <div class="alert-meta">
          <span class="severity-pill" :class="`pill-${item.severity}`">
            {{ severityLabel(item.severity) }}
          </span>
          <span class="alert-source">{{ item.source }}</span>
          <time class="alert-time">{{ item.time }}</time>
        </div>
        <p class="alert-msg">{{ item.message }}</p>
      </li>

      <li v-if="filteredAlerts.length === 0" class="alert-empty">
        当前级别“{{ severityLabel(activeFilter) }}”下没有遥测提醒。
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AlertEvent, AlertSeverity } from '../../types/dashboard'

type FilterOption = 'all' | AlertSeverity

const props = defineProps<{
  title: string
  alerts: AlertEvent[]
}>()

const activeFilter = ref<FilterOption>('all')

const filterOptions: Array<{ value: FilterOption; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'critical', label: '严重' },
  { value: 'warning', label: '警告' },
  { value: 'info', label: '提示' }
]

const filteredAlerts = computed(() => {
  if (activeFilter.value === 'all') return props.alerts
  return props.alerts.filter((a) => a.severity === activeFilter.value)
})

function countBySeverity(filter: FilterOption): number {
  if (filter === 'all') return props.alerts.length
  return props.alerts.filter((a) => a.severity === filter).length
}

function severityLabel(severity: FilterOption): string {
  return filterOptions.find(option => option.value === severity)?.label ?? '全部'
}
</script>

<style scoped>
.alert-panel {
  height: 100%;
}

.filter-tabs {
  display: flex;
  gap: 5px;
}

.filter-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 7px;
  border: 1px solid var(--border-panel);
  background: var(--bg-subtle);
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.15s ease;
}

.filter-btn.is-active {
  background: var(--accent-primary);
  color: #04111f;
  border-color: var(--accent-primary);
}

.tab-count {
  font-size: 10px;
  opacity: 0.85;
}

.alert-list {
  list-style: none;
  margin: 0;
  padding: 10px 14px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  flex: 1;
}

.alert-row {
  padding: 9px 12px;
  border-radius: 9px;
  background: var(--bg-subtle);
  border: 1px solid var(--border-panel);
  border-left-width: 3px;
}

.alert-row.sev-critical {
  border-left-color: var(--accent-danger);
}

.alert-row.sev-warning {
  border-left-color: var(--accent-warning);
}

.alert-row.sev-info {
  border-left-color: var(--accent-primary);
}

.alert-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}

.severity-pill {
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.05em;
  padding: 1.5px 6px;
  border-radius: 4px;
}

.pill-critical {
  color: var(--accent-danger);
  background: rgba(251, 113, 133, 0.16);
}

.pill-warning {
  color: var(--accent-warning);
  background: rgba(251, 191, 36, 0.16);
}

.pill-info {
  color: var(--accent-primary);
  background: rgba(34, 211, 238, 0.14);
}

.alert-source {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-primary);
}

.alert-time {
  margin-left: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
  color: var(--text-muted);
}

.alert-msg {
  margin: 0;
  font-size: 12px;
  line-height: 1.4;
  color: var(--text-secondary);
}

.alert-empty {
  text-align: center;
  padding: 28px 12px;
  font-size: 12.5px;
  color: var(--text-muted);
}
</style>
