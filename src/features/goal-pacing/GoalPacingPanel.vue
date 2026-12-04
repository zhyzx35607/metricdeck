<template>
  <section
    class="goal-pacing-panel deck-panel"
    data-testid="goal-panel"
    :aria-label="`${metricLabel} goal pacing`"
  >
    <header class="goal-header">
      <div>
        <p class="goal-eyebrow">
          CUMULATIVE GOAL
        </p>
        <h2>{{ metricLabel }}</h2>
        <p class="goal-period-label">
          {{ periodLabel }}
        </p>
      </div>
      <button
        class="goal-close"
        type="button"
        aria-label="Close goal details"
        @click="$emit('close')"
      >
        ×
      </button>
    </header>

    <form
      class="goal-setup"
      data-snapshot-exclude
      @submit.prevent="saveGoal"
    >
      <label>
        Period
        <select
          v-model="period"
          data-testid="goal-period"
        >
          <option value="month">Monthly</option>
          <option value="quarter">Quarterly</option>
        </select>
      </label>
      <label>
        Baseline ({{ unit }})
        <input
          v-model.number="baseline"
          data-testid="goal-baseline"
          type="number"
          step="any"
          required
        >
      </label>
      <label>
        Target ({{ unit }})
        <input
          v-model.number="target"
          data-testid="goal-target"
          type="number"
          step="any"
          :min="baseline + 0.000001"
          required
        >
      </label>
      <label>
        Pacing
        <select
          v-model="pacing"
          data-testid="goal-pacing"
        >
          <option value="calendar">Calendar days</option>
          <option value="weekdays">Weekdays</option>
        </select>
      </label>
      <button
        class="goal-save"
        type="submit"
        data-testid="goal-save"
        :disabled="!canSave"
      >
        {{ goal ? 'Save target' : 'Set goal' }}
      </button>
    </form>

    <p
      v-if="!goal"
      class="goal-hint"
    >
      Baseline defaults to the nearest available observation. You can edit it before setting the goal.
    </p>
    <div
      v-if="progress"
      class="goal-content"
    >
      <div class="goal-progress-head">
        <div class="goal-progress-summary">
          <span
            class="progress-state"
            :data-status="paceStatus"
          >{{ paceStatus }}</span>
          <strong data-testid="goal-actual">{{ formatAmount(progress.actual) }} <small>{{ unit }}</small></strong>
          <span>Actual of {{ formatAmount(target) }} {{ unit }} target</span>
        </div>
        <div class="goal-percent">
          <strong>{{ Math.round(progress.progressPercent) }}%</strong><span>of target</span>
        </div>
      </div>
      <div
        class="goal-progress-track"
        role="progressbar"
        :aria-valuenow="Math.round(progress.progressPercent)"
        aria-valuemin="0"
        aria-valuemax="100"
        :aria-label="`${metricLabel} goal completion`"
      >
        <span :style="{ width: `${Math.max(0, Math.min(progress.progressPercent, 100))}%` }" />
        <i
          :style="{ left: `${Math.max(0, Math.min(plannedPercent, 100))}%` }"
          aria-hidden="true"
        />
      </div>
      <div class="goal-track-legend">
        <span><i class="legend-actual" /> Actual</span><span><i class="legend-planned" /> Planned pace</span>
      </div>

      <p
        v-if="!progress.hasObservation"
        class="goal-missing"
        role="status"
        data-testid="goal-missing-observation"
      >
        No observations recorded in this period yet. Progress starts from the baseline.
      </p>

      <div class="goal-stats">
        <div class="goal-stat">
          <span>Planned today</span>
          <strong data-testid="goal-planned">{{ formatAmount(progress.planned) }} <small>{{ unit }}</small></strong>
          <em>Linear pace through {{ periodEndLabel }}</em>
        </div>
        <div class="goal-stat">
          <span>Remaining</span>
          <strong data-testid="goal-remaining">{{ formatAmount(progress.remaining) }} <small>{{ unit }}</small></strong>
          <em>Target minus actual progress</em>
        </div>
        <div class="goal-stat">
          <span>Required per {{ pacing === 'weekdays' ? 'weekday' : 'day' }}</span>
          <strong data-testid="goal-required-pace">{{ progress.requiredDailyPace === null ? '—' : `${formatAmount(progress.requiredDailyPace)} ${unit}` }}</strong>
          <em>{{ progress.remainingDays }} {{ pacing === 'weekdays' ? 'weekdays' : 'days' }} remaining</em>
        </div>
        <div class="goal-stat projection-stat">
          <span>Linear projection</span>
          <strong data-testid="goal-projection">{{ progress.projection === null ? '—' : `${formatAmount(progress.projection)} ${unit}` }}</strong>
          <em>Period-end value at the current observed pace</em>
        </div>
      </div>
      <p
        v-if="progress.status === 'completed'"
        class="goal-complete"
        role="status"
        data-testid="goal-complete"
      >
        Goal reached.
      </p>
      <p
        v-else-if="progress.requiredDailyPace === null && progress.remaining > 0"
        class="goal-no-days"
        role="status"
      >
        No pacing days remain in this period.
      </p>
    </div>
    <div
      v-else
      class="goal-empty"
      data-testid="goal-empty"
    >
      Set a target to see your progress and required pace.
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { calculateGoalProgress } from './goal'
import type { GoalPacing, GoalPeriod, MetricGoal, MetricObservation } from './goal'

const props = defineProps<{
  metricId: string
  metricLabel: string
  unit: string
  observations: MetricObservation[]
  goal?: MetricGoal
}>()

const emit = defineEmits<{
  (event: 'save', goal: MetricGoal): void
  (event: 'close'): void
}>()

const period = ref<GoalPeriod>('quarter')
const pacing = ref<GoalPacing>('calendar')
const baseline = ref(0)
const target = ref(100)
const periodStart = ref(currentPeriodStart('quarter'))

watch(() => props.goal, (goal) => {
  if (goal) {
    period.value = goal.period
    pacing.value = goal.pacing
    baseline.value = goal.baseline
    target.value = goal.target
    periodStart.value = goal.periodStart
    return
  }
  period.value = 'quarter'
  pacing.value = 'calendar'
  periodStart.value = currentPeriodStart(period.value)
  baseline.value = suggestedBaseline(periodStart.value)
  target.value = suggestedTarget(baseline.value)
}, { immediate: true })

watch(period, (value) => {
  periodStart.value = currentPeriodStart(value)
})

const draft = computed<MetricGoal>(() => ({
  metricId: props.metricId,
  period: period.value,
  periodStart: periodStart.value,
  baseline: Number(baseline.value),
  target: Number(target.value),
  pacing: pacing.value
}))

const progress = computed(() => props.goal ? calculateGoalProgress(draft.value, props.observations) : null)
const canSave = computed(() => Number.isFinite(baseline.value) && Number.isFinite(target.value) && target.value > baseline.value)
const plannedPercent = computed(() => {
  if (!progress.value || target.value <= baseline.value) return 0
  return ((progress.value.planned - baseline.value) / (target.value - baseline.value)) * 100
})
const periodLabel = computed(() => `${period.value === 'month' ? 'Monthly' : 'Quarterly'} goal · ${periodStart.value.slice(0, 7)}`)
const periodEndLabel = computed(() => progress.value?.periodEnd ?? '')
const paceStatus = computed(() => {
  if (!progress.value) return ''
  if (progress.value.status === 'completed') return 'Goal reached'
  if (!progress.value.hasObservation) return 'Awaiting observations'
  const tolerance = Math.max((target.value - baseline.value) * 0.015, 0.01)
  if (progress.value.actual >= progress.value.planned + tolerance) return 'Ahead of pace'
  if (progress.value.actual <= progress.value.planned - tolerance) return 'Behind pace'
  return 'On pace'
})

function currentPeriodStart(value: GoalPeriod): string {
  const now = new Date()
  const month = value === 'quarter' ? Math.floor(now.getUTCMonth() / 3) * 3 : now.getUTCMonth()
  return new Date(Date.UTC(now.getUTCFullYear(), month, 1)).toISOString().slice(0, 10)
}

function suggestedBaseline(start: string): number {
  const observations = [...props.observations].sort((left, right) => left.date.localeCompare(right.date))
  const prior = observations.filter(observation => observation.date < start).at(-1)
  const inPeriod = observations.find(observation => observation.date >= start)
  return prior?.value ?? inPeriod?.value ?? 0
}

function suggestedTarget(value: number): number {
  return value >= 0 ? Math.max(value * 1.2, value + 1) : value + Math.max(Math.abs(value) * 0.2, 1)
}

function formatAmount(value: number): string {
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 })
}

function saveGoal(): void {
  if (!canSave.value) return
  const goal = { ...draft.value, target: Number(target.value), baseline: Number(baseline.value) }
  // The parent owns persistence and keeps metric observations separate from goal settings.
  emit('save', goal)
}
</script>

<style scoped>
.goal-pacing-panel { padding: 18px; gap: 14px; color: var(--text-primary); }
.goal-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; }
.goal-header h2 { margin: 2px 0 0; font-size: 17px; }
.goal-eyebrow { margin: 0; color: var(--text-muted); font: 700 9px ui-monospace, monospace; letter-spacing: .11em; }
.goal-period-label { margin: 4px 0 0; color: var(--text-secondary); font-size: 11px; }
.goal-close { border: 0; background: transparent; color: var(--text-muted); font-size: 24px; line-height: 1; cursor: pointer; }
.goal-setup { display: grid; grid-template-columns: 1fr 1fr 1fr 1fr auto; gap: 9px; align-items: end; padding-bottom: 13px; border-bottom: 1px solid var(--grid-line); }
.goal-setup label { display: grid; gap: 5px; color: var(--text-muted); font-size: 10px; font-weight: 600; }
.goal-setup input,.goal-setup select { width: 100%; min-width: 0; height: 34px; border: 1px solid var(--border-panel); border-radius: 6px; padding: 6px 8px; background: var(--bg-subtle); color: var(--text-primary); font-size: 12px; }
.goal-save { height: 34px; border: 1px solid var(--border-strong); border-radius: 6px; padding: 0 12px; background: color-mix(in srgb, var(--accent-primary) 15%, var(--bg-subtle)); color: var(--text-primary); font-size: 11px; font-weight: 700; cursor: pointer; }
.goal-save:disabled { opacity: .45; cursor: not-allowed; }
.goal-hint { margin: -5px 0 0; color: var(--text-muted); font-size: 10px; }
.goal-content { display: grid; gap: 9px; }
.goal-progress-head { display: flex; justify-content: space-between; align-items: flex-end; gap: 16px; }
.goal-progress-summary { display: grid; gap: 3px; color: var(--text-muted); font-size: 10px; }
.goal-progress-summary strong { color: var(--text-primary); font-size: 22px; font-variant-numeric: tabular-nums; }
.goal-progress-summary small,.goal-stat small { font-size: .65em; font-weight: 600; color: var(--text-muted); }
.progress-state { color: var(--accent-success); font-size: 10px; font-weight: 700; letter-spacing: .04em; }
.progress-state[data-status="Behind pace"] { color: var(--accent-warning); }
.progress-state[data-status="Awaiting observations"] { color: var(--text-muted); }
.goal-percent { display: grid; text-align: right; color: var(--text-muted); font-size: 10px; }
.goal-percent strong { color: var(--text-primary); font-size: 19px; font-variant-numeric: tabular-nums; }
.goal-progress-track { height: 9px; position: relative; border-radius: 99px; background: var(--bg-subtle); overflow: visible; }
.goal-progress-track > span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--accent-primary), var(--accent-secondary)); }
.goal-progress-track > i { position: absolute; top: -3px; width: 2px; height: 15px; background: var(--text-primary); box-shadow: 0 0 0 1px var(--bg-panel); }
.goal-track-legend { display: flex; gap: 15px; color: var(--text-muted); font-size: 9px; }
.goal-track-legend span { display: inline-flex; align-items: center; gap: 5px; }
.goal-track-legend i { width: 8px; height: 8px; border-radius: 50%; }
.legend-actual { background: var(--accent-primary); }
.legend-planned { background: var(--text-primary); }
.goal-missing,.goal-no-days,.goal-complete { margin: 0; padding: 8px 10px; border-radius: 6px; background: var(--bg-subtle); color: var(--text-secondary); font-size: 10px; }
.goal-complete { color: var(--accent-success); }
.goal-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.goal-stat { min-width: 0; display: grid; align-content: start; gap: 5px; padding: 10px; border: 1px solid var(--grid-line); border-radius: 8px; }
.goal-stat > span { color: var(--text-muted); font-size: 9px; }
.goal-stat strong { overflow-wrap: anywhere; font-size: 15px; font-variant-numeric: tabular-nums; }
.goal-stat em { color: var(--text-muted); font-size: 9px; font-style: normal; line-height: 1.35; }
.projection-stat { border-color: color-mix(in srgb, var(--accent-secondary) 32%, var(--grid-line)); }
.goal-empty { padding: 12px; color: var(--text-muted); font-size: 11px; }
@media (max-width: 760px) {
  .goal-setup { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .goal-save { grid-column: 1 / -1; }
  .goal-stats { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
