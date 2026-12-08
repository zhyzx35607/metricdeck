<template>
  <article class="deck-panel metric-goal-card" data-testid="metric-goal-card">
    <header class="goal-card-header">
      <div>
        <span class="goal-card-eyebrow">目标进度</span>
        <h2>本期指标目标</h2>
      </div>
      <span v-if="goalViews.length" class="goal-card-count">{{ goalViews.length }} 项</span>
    </header>

    <p v-if="!goalViews.length" class="goal-card-empty">打开指标详情即可设置周目标或月目标。</p>

    <section v-for="item in goalViews" :key="`${item.goal.metricId}-${item.goal.period}`" class="goal-card-metric" :data-testid="`metric-goal-card-${item.goal.metricId}-${item.goal.period}`">
      <div class="goal-card-metric-head">
        <strong>{{ item.metric.label }}</strong>
        <span :data-reached="item.progress.reached">{{ item.progress.reached ? '已达目标' : '进行中' }}</span>
      </div>
      <p class="goal-card-period">{{ item.goal.period === 'week' ? '本周' : '本月' }} · {{ item.progress.periodStart }} 至 {{ item.progress.periodEnd }} · {{ item.goal.direction === 'increase' ? '越高越好' : '越低越好' }}</p>
      <p class="goal-card-method">统计口径：{{ calculationLabel(item.metric) }}</p>

      <div class="goal-card-values">
        <span>当前值<strong data-testid="metric-goal-card-current">{{ item.progress.current === null ? '暂无数据' : `${formatAmount(item.progress.current)} ${item.metric.unit}` }}</strong></span>
        <span>目标值<strong>{{ formatAmount(item.progress.target) }} {{ item.metric.unit }}</strong></span>
        <span v-if="item.progress.completionPercent !== null">完成进度<strong>{{ Math.round(item.progress.completionPercent) }}%</strong></span>
      </div>

      <div
        v-if="item.progress.current !== null"
        class="goal-card-ruler"
        role="img"
        :aria-label="`${item.metric.label} 当前值 ${formatAmount(item.progress.current)} ${item.metric.unit}，目标线 ${formatAmount(item.progress.target)} ${item.metric.unit}`"
      >
        <span class="goal-card-ruler-track" />
        <span class="goal-card-target-line" :style="{ left: `${rulerPosition(item, item.progress.target)}%` }" />
        <span class="goal-card-current-marker" :style="{ left: `${rulerPosition(item, item.progress.current)}%` }" />
      </div>
      <div v-if="item.progress.current !== null" class="goal-card-ruler-legend">
        <span>当前值 {{ formatAmount(item.progress.current) }} {{ item.metric.unit }}</span>
        <span>目标线 {{ formatAmount(item.progress.target) }} {{ item.metric.unit }}</span>
      </div>

      <div v-if="item.progress.completionPercent !== null" class="goal-card-track" role="progressbar" :aria-label="`${item.metric.label} 目标完成进度`" :aria-valuenow="Math.round(clampPercent(item.progress.completionPercent))" aria-valuemin="0" aria-valuemax="100">
        <span :style="{ width: `${clampPercent(item.progress.completionPercent)}%` }" />
      </div>
      <p class="goal-card-gap" :data-reached="item.progress.reached">{{ describeGap(item) }}</p>
    </section>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { calculateGoalProgress } from '../data/goal'
import type { MetricGoal } from '../data/goal'
import type { KpiMetric } from '../../../types/dashboard'

const props = defineProps<{
  goals: MetricGoal[]
  metrics: KpiMetric[]
}>()

const goalViews = computed(() => props.goals.flatMap(goal => {
  const metric = props.metrics.find(item => item.id === goal.metricId)
  if (!metric) return []
  return [{ goal, metric, progress: calculateGoalProgress(goal, metric.value, metric.observations ?? [], undefined, metric.cumulative ?? false) }]
}))

function describeGap(item: (typeof goalViews.value)[number]): string {
  if (item.progress.current === null) return '暂无本期数据，无法计算与目标的差距。'
  const { gap, reached } = item.progress
  if (item.goal.direction === 'decrease') {
    if (reached) return gap === 0 ? '已达到降低目标。' : `已低于上限 ${formatAmount(Math.abs(gap))} ${item.metric.unit}`
    return `超过上限 ${formatAmount(gap)} ${item.metric.unit}`
  }
  if (reached) return gap < 0 ? `已超出目标 ${formatAmount(Math.abs(gap))} ${item.metric.unit}` : '已达到目标。'
  return `还差 ${formatAmount(gap)} ${item.metric.unit}`
}

function calculationLabel(metric: KpiMetric): string {
  const label = metric.aggregation === 'sum'
    ? '求和'
    : metric.aggregation === 'count'
      ? '计数'
      : metric.aggregation === 'average'
        ? '平均值'
        : '沿用现有指标口径'
  if (metric.cumulative && metric.aggregation) return `${label}，按本期累计值差计算`
  return metric.cumulative ? '累计值按本期起点差计算' : label
}

function rulerPosition(item: (typeof goalViews.value)[number], value: number): number {
  const current = item.progress.current ?? item.progress.target
  const lower = Math.min(current, item.progress.target)
  const upper = Math.max(current, item.progress.target)
  const padding = Math.max((upper - lower) * 0.15, Math.abs(upper) * 0.05, 1)
  return 8 + ((value - (lower - padding)) / (upper - lower + padding * 2)) * 84
}

function formatAmount(value: number): string {
  return value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(value, 100))
}
</script>

<style scoped>
.metric-goal-card { height: 100%; min-height: 0; overflow: auto; padding: 14px 16px; color: var(--text-primary); }
.goal-card-header, .goal-card-metric-head, .goal-card-values { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.goal-card-eyebrow { color: var(--text-muted); font: 700 9px ui-monospace, monospace; letter-spacing: .1em; }
.goal-card-header h2 { margin: 2px 0 0; font-size: 15px; }
.goal-card-count, .goal-card-empty { color: var(--text-muted); font-size: 10px; }
.goal-card-empty { margin: 16px 0 0; }
.goal-card-metric { display: grid; gap: 8px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--grid-line); }
.goal-card-metric-head { font-size: 11px; }
.goal-card-metric-head span { color: var(--accent-warning); font-size: 9px; font-weight: 700; }
.goal-card-metric-head span[data-reached="true"] { color: var(--accent-success); }
.goal-card-period, .goal-card-method { margin: -5px 0 0; color: var(--text-muted); font-size: 9px; }
.goal-card-method { margin: -4px 0 0; }
.goal-card-values { align-items: flex-start; color: var(--text-muted); font-size: 9px; }
.goal-card-values span { display: grid; gap: 3px; }
.goal-card-values strong { color: var(--text-primary); font-size: 12px; font-variant-numeric: tabular-nums; }
.goal-card-ruler { position: relative; height: 12px; }
.goal-card-ruler-track { position: absolute; top: 5px; left: 4%; right: 4%; height: 2px; border-radius: 2px; background: var(--grid-line); }
.goal-card-target-line, .goal-card-current-marker { position: absolute; z-index: 1; transform: translateX(-50%); }
.goal-card-target-line { top: 0; height: 12px; border-left: 2px dashed var(--accent-warning); }
.goal-card-current-marker { top: 2px; width: 8px; height: 8px; border: 2px solid var(--bg-panel); border-radius: 50%; background: var(--accent-primary); }
.goal-card-ruler-legend { display:flex; justify-content:space-between; gap:12px; color:var(--text-muted); font-size:9px; font-variant-numeric:tabular-nums; }
.goal-card-track { height: 7px; position: relative; border-radius: 99px; background: var(--bg-subtle); }
.goal-card-track > span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent-primary), var(--accent-secondary)); }
.goal-card-gap { margin: 0; color: var(--text-secondary); font-size: 10px; }
.goal-card-gap[data-reached="true"] { color: var(--accent-success); }
</style>
