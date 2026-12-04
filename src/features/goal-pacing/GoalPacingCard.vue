<template>
  <article class="deck-panel dashboard-goal-card" data-testid="goal-pacing-card">
    <header class="goal-card-header">
      <div>
        <span class="goal-card-eyebrow">GOAL TRACKING</span>
        <h2>Goal pace</h2>
      </div>
      <span v-if="goalViews.length" class="goal-card-count">{{ goalViews.length }} active</span>
    </header>

    <p v-if="!goalViews.length" class="goal-card-empty">Open a cumulative metric to set a goal.</p>

    <div v-for="item in goalViews" :key="item.goal.metricId" class="goal-card-metric">
      <div class="goal-card-metric-head">
        <strong>{{ item.metric.label }}</strong>
        <span :data-status="item.progress.status">{{ statusLabel(item.progress.status) }}</span>
      </div>
      <p class="goal-card-period">{{ item.goal.period === 'quarter' ? 'Quarterly' : 'Monthly' }} goal · through {{ item.progress.periodEnd }}</p>
      <div class="goal-card-amounts">
        <span><strong>{{ formatAmount(item.progress.actual) }}</strong> {{ item.metric.unit }} actual</span>
        <span>{{ formatAmount(item.progress.planned) }} {{ item.metric.unit }} planned</span>
        <span>Target {{ formatAmount(item.goal.target) }} {{ item.metric.unit }}</span>
      </div>
      <div class="goal-card-track" role="progressbar" :aria-label="`${item.metric.label} progress to target`" :aria-valuenow="Math.round(item.progress.progressPercent)" aria-valuemin="0" aria-valuemax="100">
        <span :style="{ width: `${clampPercent(item.progress.progressPercent)}%` }" />
        <i :style="{ left: `${clampPercent(plannedPercent(item))}%` }" aria-hidden="true" />
      </div>
      <div class="goal-card-stats">
        <span>Remaining <strong>{{ formatAmount(item.progress.remaining) }} {{ item.metric.unit }}</strong></span>
        <span>Required / {{ item.goal.pacing === 'weekdays' ? 'weekday' : 'day' }} <strong>{{ formatPace(item.progress.requiredDailyPace, item.metric.unit) }}</strong></span>
        <span>Linear projection <strong>{{ formatPace(item.progress.projection, item.metric.unit) }}</strong></span>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { calculateGoalProgress } from './goal'
import type { GoalStatus, MetricGoal } from './goal'
import type { KpiMetric } from '../../types/dashboard'

const props = defineProps<{
  goals: MetricGoal[]
  metrics: KpiMetric[]
}>()

const goalViews = computed(() => props.goals.flatMap(goal => {
  const metric = props.metrics.find(item => item.id === goal.metricId)
  if (!metric) return []
  return [{ goal, metric, progress: calculateGoalProgress(goal, metric.observations ?? []) }]
}))

function clampPercent(value: number): number {
  return Math.max(0, Math.min(value, 100))
}

function plannedPercent(item: (typeof goalViews.value)[number]): number {
  const size = item.goal.target - item.goal.baseline
  return size > 0 ? ((item.progress.planned - item.goal.baseline) / size) * 100 : 0
}

function formatAmount(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function formatPace(value: number | null, unit: string): string {
  return value === null ? '—' : `${formatAmount(value)} ${unit}`
}

function statusLabel(status: GoalStatus): string {
  if (status === 'completed') return 'Goal reached'
  if (status === 'no-data') return 'Awaiting observations'
  if (status === 'not-started') return 'Not started'
  if (status === 'ended') return 'Period ended'
  if (status === 'behind') return 'Behind pace'
  return 'On pace'
}
</script>

<style scoped>
.dashboard-goal-card { height: 100%; min-height: 0; overflow: auto; padding: 14px 16px; color: var(--text-primary); }
.goal-card-header,.goal-card-metric-head,.goal-card-amounts,.goal-card-stats { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.goal-card-eyebrow { color: var(--text-muted); font: 700 9px ui-monospace, monospace; letter-spacing: .1em; }
.goal-card-header h2 { margin: 2px 0 0; font-size: 15px; }
.goal-card-count,.goal-card-empty { color: var(--text-muted); font-size: 10px; }
.goal-card-empty { margin: 16px 0 0; }
.goal-card-metric { display: grid; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--grid-line); }
.goal-card-metric-head { font-size: 11px; }
.goal-card-period { margin:-5px 0 0; color:var(--text-muted); font-size:9px; }
.goal-card-metric-head span { color: var(--accent-success); font-size: 9px; font-weight: 700; }
.goal-card-metric-head span[data-status="behind"] { color: var(--accent-warning); }
.goal-card-metric-head span[data-status="no-data"] { color: var(--text-muted); }
.goal-card-amounts { color: var(--text-muted); font-size: 9px; }
.goal-card-amounts strong { color: var(--text-primary); font-size: 15px; }
.goal-card-track { height: 7px; position: relative; border-radius: 99px; background: var(--bg-subtle); }
.goal-card-track > span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg,var(--accent-primary),var(--accent-secondary)); }
.goal-card-track > i { position: absolute; top: -2px; width: 2px; height: 11px; background: var(--text-primary); }
.goal-card-stats { align-items: flex-start; color: var(--text-muted); font-size: 9px; }
.goal-card-stats span { display: grid; gap: 3px; }
.goal-card-stats strong { color: var(--text-primary); font-size: 10px; font-variant-numeric: tabular-nums; }
</style>
