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
        目标值<span v-if="unit">（{{ unit }}）</span>
        <input v-model.number="target" data-testid="metric-goal-target" type="number" step="any" required :aria-invalid="!canSave" aria-describedby="metric-goal-target-error">
        <span v-if="!canSave" id="metric-goal-target-error" class="goal-target-error" data-testid="metric-goal-target-error" role="alert">目标值必须是有效数字。</span>
      </label>
      <label>
        改善方向
        <select v-model="direction" data-testid="metric-goal-direction">
          <option value="increase">越高越好</option>
          <option value="decrease">越低越好</option>
        </select>
      </label>
      <label v-if="aggregationOptions?.length">
        目标统计口径
        <select :value="aggregation ?? 'sum'" data-testid="metric-goal-aggregation" @change="changeAggregation">
          <option v-for="method in aggregationOptions" :key="method" :value="method">{{ aggregationName(method) }}</option>
        </select>
      </label>
      <button class="goal-save" type="submit" data-testid="metric-goal-save" :disabled="!canSave">
        {{ goal ? '保存目标' : '设置目标' }}
      </button>
      <button
        v-if="clearable && goal"
        class="goal-clear"
        type="button"
        data-testid="metric-goal-clear"
        @click="$emit('remove', period)"
      >清除{{ period === 'week' ? '本周' : '本月' }}目标</button>
    </form>

    <p v-if="saveFeedback" class="goal-save-feedback" data-testid="metric-goal-save-feedback" role="status">{{ saveFeedback }}</p>

    <div class="goal-content">
      <p v-if="isPreview" class="goal-preview-note" data-testid="metric-goal-preview">
        {{ goal ? '修改尚未保存，以下为目标预览。' : `尚未设置${periodLabel}，以下为目标预览。` }}
      </p>
      <div class="goal-summary">
        <div class="goal-current">
          <span>本期当前值</span>
          <strong data-testid="metric-goal-current">{{ progress.current === null ? '暂无数据' : formatWithUnit(progress.current) }}</strong>
        </div>
        <div class="goal-target">
          <span>{{ isPreview ? '目标值预览' : '目标值' }}</span>
          <strong data-testid="metric-goal-target-value">{{ canSave ? formatWithUnit(progress.target) : '请输入有效目标值' }}</strong>
        </div>
        <div v-if="canSave && progress.completionPercent !== null" class="goal-completion" data-testid="metric-goal-completion">
          <span>{{ isPreview ? '预计完成进度' : '完成进度' }}</span>
          <strong>{{ Math.round(progress.completionPercent) }}%</strong>
        </div>
      </div>

      <div v-if="canSave && progress.completionPercent !== null" class="goal-progress-track" role="progressbar" :aria-valuenow="Math.round(clampPercent(progress.completionPercent))" aria-valuemin="0" aria-valuemax="100" :aria-label="`${metricLabel} ${isPreview ? '目标预览完成进度' : '目标完成进度'}`">
        <span :style="{ width: `${clampPercent(progress.completionPercent)}%` }" />
      </div>

      <p class="goal-gap" data-testid="metric-goal-gap" :data-reached="isPreview ? undefined : progress.reached">
        {{ gapDescription }}
      </p>
      <p class="goal-status" data-testid="metric-goal-status" :data-reached="isPreview ? undefined : progress.reached" aria-live="polite">
        {{ statusDescription }}
      </p>
      <p class="goal-period-note">{{ period === 'week' ? '本周' : '本月' }}：{{ progress.periodStart }} 至 {{ progress.periodEnd }}</p>
      <p v-if="asOfDate" class="goal-period-note" data-testid="metric-goal-cutoff">当前值统计截至：{{ asOfDate }}</p>
      <p class="goal-method-note">统计口径：{{ calculationLabel }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { calculateGoalProgress } from '../data/goal'
import type { GoalPeriod, ImprovementDirection, MetricAggregation, MetricGoal, MetricObservation } from '../data/goal'

const props = defineProps<{
  metricId: string
  metricLabel: string
  unit: string
  currentValue: number | null
  observations: MetricObservation[]
  cumulative?: boolean
  aggregation?: MetricAggregation
  aggregationOptions?: MetricAggregation[]
  periodValues?: Record<GoalPeriod, number | null>
  asOfDate?: string
  clearable?: boolean
  goals: MetricGoal[]
}>()

const emit = defineEmits<{
  (event: 'save', goal: MetricGoal): void
  (event: 'remove', period: GoalPeriod): void
  (event: 'aggregation-change', aggregation: MetricAggregation): void
  (event: 'close'): void
}>()

const period = ref<GoalPeriod>(props.goals.some(goal => goal.period === 'week') && !props.goals.some(goal => goal.period === 'month') ? 'week' : 'month')
const direction = ref<ImprovementDirection>('increase')
const target = ref<number | string>(0)
const pendingSave = ref<MetricGoal | null>(null)
const saveFeedback = ref('')

const goal = computed(() => props.goals.find(item => item.period === period.value))
const canSave = computed(() => typeof target.value === 'number' && Number.isFinite(target.value))
const isPreview = computed(() => !goal.value || !canSave.value || goal.value.target !== target.value || goal.value.direction !== direction.value)
const draft = computed<MetricGoal>(() => ({
  metricId: props.metricId,
  period: period.value,
  target: Number(target.value),
  direction: direction.value
}))
const currentValueForPeriod = computed(() => props.periodValues ? props.periodValues[period.value] : props.currentValue)
const progress = computed(() => calculateGoalProgress(draft.value, currentValueForPeriod.value, props.observations, props.asOfDate, props.cumulative ?? false))

watch([period, () => props.goals], () => {
  direction.value = goal.value?.direction ?? 'increase'
  target.value = goal.value?.target ?? suggestedTarget(progress.value.current, direction.value)
  if (pendingSave.value) {
    const saved = goal.value
    const submitted = pendingSave.value
    if (saved?.metricId === submitted.metricId && saved.period === submitted.period && saved.target === submitted.target && saved.direction === submitted.direction) {
      saveFeedback.value = `${period.value === 'week' ? '本周' : '本月'}目标已保存。`
    }
    pendingSave.value = null
  }
}, { immediate: true })
watch([period, target, direction], () => {
  saveFeedback.value = ''
}, { flush: 'sync' })
watch(direction, value => {
  if (!goal.value) target.value = suggestedTarget(progress.value.current, value)
})

const periodLabel = computed(() => `${period.value === 'week' ? '本周' : '本月'}目标`)
const statusDescription = computed(() => {
  if (!goal.value) return `尚未设置${periodLabel.value}`
  if (isPreview.value) return '目标预览，保存后生效'
  if (progress.value.current === null) return '暂无数据，无法判断目标状态'
  return progress.value.reached ? '已达成目标' : '进行中'
})
const calculationLabel = computed(() => {
  const method = props.aggregation ? aggregationName(props.aggregation) : ''
  if (method && props.cumulative) return `${method}，按本期累计值差计算`
  if (method) return method
  return props.cumulative ? '累计值按本期起点差计算' : '沿用现有指标计算结果'
})

function aggregationName(method: MetricAggregation): string {
  if (method === 'sum') return '求和'
  if (method === 'count') return '计数'
  return '平均值'
}

function changeAggregation(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  if (value === 'sum' || value === 'count' || value === 'average') emit('aggregation-change', value)
}
const gapDescription = computed(() => {
  if (!canSave.value) return '请输入有效目标值后查看预览。'
  if (progress.value.current === null) return '暂无本期数据，暂时无法计算与目标的差距。'
  const gap = progress.value.gap
  if (direction.value === 'decrease') {
    if (gap > 0) return `超过上限 ${formatAmount(gap)} ${props.unit}`
    if (gap < 0) return `已低于上限 ${formatAmount(Math.abs(gap))} ${props.unit}`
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

function formatWithUnit(value: number): string {
  return props.unit ? `${formatAmount(value)} ${props.unit}` : formatAmount(value)
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(value, 100))
}

function saveGoal(): void {
  if (!canSave.value) return
  saveFeedback.value = ''
  pendingSave.value = { ...draft.value, target: Number(target.value) }
  emit('save', pendingSave.value)
}
</script>

<style scoped>
.metric-goal-panel { display: grid; gap: 14px; padding: 18px; color: var(--text-primary); }
.goal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
.goal-header h2 { margin: 2px 0 0; font-size: 17px; }
.goal-eyebrow { margin: 0; color: var(--text-muted); font: 700 9px ui-monospace, monospace; letter-spacing: .1em; }
.goal-period-label { margin: 4px 0 0; color: var(--text-secondary); font-size: 11px; }
.goal-close { border: 0; background: transparent; color: var(--text-muted); font-size: 24px; line-height: 1; cursor: pointer; }
.goal-setup { display: grid; grid-template-columns: repeat(auto-fit, minmax(125px, 1fr)) auto; gap: 9px; align-items: end; padding-bottom: 13px; border-bottom: 1px solid var(--grid-line); }
.goal-setup label { display: grid; gap: 5px; color: var(--text-muted); font-size: 10px; font-weight: 600; }
.goal-setup input, .goal-setup select { width: 100%; min-width: 0; height: 34px; border: 1px solid var(--border-panel); border-radius: 6px; padding: 6px 8px; background: var(--bg-subtle); color: var(--text-primary); font-size: 12px; }
.goal-target-error { color: var(--accent-danger, #c2410c); font-size: 10px; }
.goal-save { height: 34px; border: 1px solid var(--border-strong); border-radius: 6px; padding: 0 12px; background: color-mix(in srgb, var(--accent-primary) 15%, var(--bg-subtle)); color: var(--text-primary); font-size: 11px; font-weight: 700; cursor: pointer; }
.goal-save:disabled { opacity: .45; cursor: not-allowed; }
.goal-clear { height: 34px; border: 1px solid var(--border-panel); border-radius: 6px; padding: 0 10px; background: var(--bg-subtle); color: var(--text-secondary); font-size: 11px; font-weight: 600; cursor: pointer; }
.goal-content { display: grid; gap: 10px; }
.goal-preview-note, .goal-save-feedback { margin: 0; color: var(--text-secondary); font-size: 11px; }
.goal-save-feedback { color: var(--accent-success); }
.goal-summary { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: end; gap: 16px; }
.goal-summary > div { display: grid; gap: 4px; color: var(--text-muted); font-size: 10px; }
.goal-summary strong { color: var(--text-primary); font-size: 16px; font-variant-numeric: tabular-nums; }
.goal-current strong { font-size: 22px; }
.goal-progress-track { height: 8px; border-radius: 99px; background: var(--bg-subtle); overflow: hidden; }
.goal-progress-track > span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent-primary), var(--accent-secondary)); }
.goal-gap { margin: 0; padding: 9px 11px; border-radius: 7px; background: var(--bg-subtle); color: var(--text-secondary); font-size: 11px; }
.goal-gap[data-reached="true"] { color: var(--accent-success); }
.goal-status { margin: -4px 0 0; color: var(--text-secondary); font-size: 11px; font-weight: 700; }
.goal-status[data-reached="true"] { color: var(--accent-success); }
.goal-period-note, .goal-method-note { margin: 0; color: var(--text-muted); font-size: 9px; }
@media (max-width: 760px) {
  .goal-setup { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .goal-save { grid-column: 1 / -1; }
}
</style>
