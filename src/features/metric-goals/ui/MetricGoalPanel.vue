<template>
  <section class="metric-goal-panel deck-panel" data-testid="metric-goal-panel" :aria-label="`${metricLabel} 目标设置`">
    <header class="goal-header">
      <div>
        <p class="goal-eyebrow">指标目标</p>
        <h2>{{ metricLabel }}</h2>
        <p class="goal-period-label">{{ periodLabel }}</p>
      </div>
      <button class="goal-close" type="button" aria-label="关闭目标设置" @click="$emit('close')">×</button>
    </header>

    <form class="goal-setup" data-snapshot-exclude @submit.prevent="saveGoal">
      <label>
        周期
        <select v-model="period" data-testid="metric-goal-period">
          <option value="week">本周</option>
          <option value="month">本月</option>
        </select>
      </label>
      <label>
        目标值（{{ unit }}）
        <input v-model.number="target" data-testid="metric-goal-target" type="number" step="any" required>
      </label>
      <label>
        改善方向
        <select v-model="direction" data-testid="metric-goal-direction">
          <option value="increase">越高越好</option>
          <option value="decrease">越低越好</option>
        </select>
      </label>
      <button class="goal-save" type="submit" data-testid="metric-goal-save" :disabled="!canSave">
        {{ goal ? '保存目标' : '设置目标' }}
      </button>
    </form>

    <div class="goal-content">
      <div class="goal-summary">
        <div class="goal-current">
          <span>本期当前值</span>
          <strong data-testid="metric-goal-current">{{ progress.current === null ? '暂无数据' : `${formatAmount(progress.current)} ${unit}` }}</strong>
        </div>
        <div class="goal-target">
          <span>目标值</span>
          <strong data-testid="metric-goal-target-value">{{ formatAmount(progress.target) }} {{ unit }}</strong>
        </div>
        <div v-if="progress.completionPercent !== null" class="goal-completion" data-testid="metric-goal-completion">
          <span>完成进度</span>
          <strong>{{ Math.round(progress.completionPercent) }}%</strong>
        </div>
      </div>

      <div v-if="progress.completionPercent !== null" class="goal-progress-track" role="progressbar" :aria-valuenow="Math.round(clampPercent(progress.completionPercent))" aria-valuemin="0" aria-valuemax="100" :aria-label="`${metricLabel} 目标完成进度`">
        <span :style="{ width: `${clampPercent(progress.completionPercent)}%` }" />
      </div>

      <p class="goal-gap" data-testid="metric-goal-gap" :data-reached="progress.reached">
        {{ gapDescription }}
      </p>
      <p class="goal-period-note">{{ period === 'week' ? '本周' : '本月' }}：{{ progress.periodStart }} 至 {{ progress.periodEnd }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { calculateGoalProgress } from '../data/goal'
import type { GoalPeriod, ImprovementDirection, MetricGoal, MetricObservation } from '../data/goal'

const props = defineProps<{
  metricId: string
  metricLabel: string
  unit: string
  currentValue: number | null
  observations: MetricObservation[]
  cumulative?: boolean
  goals: MetricGoal[]
}>()

const emit = defineEmits<{
  (event: 'save', goal: MetricGoal): void
  (event: 'close'): void
}>()

const period = ref<GoalPeriod>(props.goals.some(goal => goal.period === 'week') && !props.goals.some(goal => goal.period === 'month') ? 'week' : 'month')
const direction = ref<ImprovementDirection>('increase')
const target = ref(0)

const goal = computed(() => props.goals.find(item => item.period === period.value))
const draft = computed<MetricGoal>(() => ({
  metricId: props.metricId,
  period: period.value,
  target: Number(target.value),
  direction: direction.value
}))
const progress = computed(() => calculateGoalProgress(draft.value, props.currentValue, props.observations, undefined, props.cumulative ?? false))

watch([period, () => props.goals], () => {
  direction.value = goal.value?.direction ?? 'increase'
  target.value = goal.value?.target ?? suggestedTarget(progress.value.current, direction.value)
}, { immediate: true })
watch(direction, value => {
  if (!goal.value) target.value = suggestedTarget(progress.value.current, value)
})

const canSave = computed(() => Number.isFinite(target.value))
const periodLabel = computed(() => `${period.value === 'week' ? '本周' : '本月'}目标`)
const gapDescription = computed(() => {
  if (progress.value.current === null) return '暂无本期数据，暂时无法计算与目标的差距。'
  const gap = progress.value.gap
  if (direction.value === 'decrease') {
    if (gap > 0) return `还需降低 ${formatAmount(gap)} ${props.unit}`
    if (gap < 0) return `已低于目标 ${formatAmount(Math.abs(gap))} ${props.unit}`
    return '已达到降低目标。'
  }
  if (gap > 0) return `还差 ${formatAmount(gap)} ${props.unit}`
  if (gap < 0) return `已超出目标 ${formatAmount(Math.abs(gap))} ${props.unit}`
  return '已达到目标。'
})

function suggestedTarget(value: number | null, improvement: ImprovementDirection): number {
  if (value === null || !Number.isFinite(value)) return 0
  const change = Math.max(Math.abs(value) * 0.1, 1)
  return improvement === 'increase' ? value + change : value - change
}

function formatAmount(value: number): string {
  return value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(value, 100))
}

function saveGoal(): void {
  if (canSave.value) emit('save', { ...draft.value, target: Number(target.value) })
}
</script>

<style scoped>
.metric-goal-panel { display: grid; gap: 14px; padding: 18px; color: var(--text-primary); }
.goal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
.goal-header h2 { margin: 2px 0 0; font-size: 17px; }
.goal-eyebrow { margin: 0; color: var(--text-muted); font: 700 9px ui-monospace, monospace; letter-spacing: .1em; }
.goal-period-label { margin: 4px 0 0; color: var(--text-secondary); font-size: 11px; }
.goal-close { border: 0; background: transparent; color: var(--text-muted); font-size: 24px; line-height: 1; cursor: pointer; }
.goal-setup { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) auto; gap: 9px; align-items: end; padding-bottom: 13px; border-bottom: 1px solid var(--grid-line); }
.goal-setup label { display: grid; gap: 5px; color: var(--text-muted); font-size: 10px; font-weight: 600; }
.goal-setup input, .goal-setup select { width: 100%; min-width: 0; height: 34px; border: 1px solid var(--border-panel); border-radius: 6px; padding: 6px 8px; background: var(--bg-subtle); color: var(--text-primary); font-size: 12px; }
.goal-save { height: 34px; border: 1px solid var(--border-strong); border-radius: 6px; padding: 0 12px; background: color-mix(in srgb, var(--accent-primary) 15%, var(--bg-subtle)); color: var(--text-primary); font-size: 11px; font-weight: 700; cursor: pointer; }
.goal-save:disabled { opacity: .45; cursor: not-allowed; }
.goal-content { display: grid; gap: 10px; }
.goal-summary { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 16px; }
.goal-summary > div { display: grid; gap: 4px; color: var(--text-muted); font-size: 10px; }
.goal-summary strong { color: var(--text-primary); font-size: 16px; font-variant-numeric: tabular-nums; }
.goal-current strong { font-size: 22px; }
.goal-progress-track { height: 8px; border-radius: 99px; background: var(--bg-subtle); overflow: hidden; }
.goal-progress-track > span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent-primary), var(--accent-secondary)); }
.goal-gap { margin: 0; padding: 9px 11px; border-radius: 7px; background: var(--bg-subtle); color: var(--text-secondary); font-size: 11px; }
.goal-gap[data-reached="true"] { color: var(--accent-success); }
.goal-period-note { margin: 0; color: var(--text-muted); font-size: 9px; }
@media (max-width: 760px) {
  .goal-setup { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .goal-save { grid-column: 1 / -1; }
}
</style>
