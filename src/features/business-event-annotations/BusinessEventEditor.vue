<template>
  <section class="business-event-editor" data-testid="business-event-editor" aria-label="业务事件">
    <header class="event-header">
      <h3>{{ metricId ? '指标业务事件' : '业务事件' }}</h3>
      <div class="event-actions">
        <label v-if="!metricId && modelValue.events.length" class="event-visibility">
          <input :checked="modelValue.hidden" type="checkbox" data-testid="event-hidden" @change="toggleHidden">
          隐藏全部事件
        </label>
        <button type="button" data-testid="event-add" @click="addEvent">添加事件</button>
      </div>
    </header>

    <form v-if="editing" class="event-form" @submit.prevent="saveEvent">
      <label class="event-title-field">
        事件标题
        <input ref="titleInput" v-model="draft.title" data-testid="event-title" required placeholder="例如，三天促销上线">
      </label>
      <label>
        开始日期
        <input v-model="draft.startDate" data-testid="event-start" type="date" required @change="updateStartDate">
      </label>
      <label>
        结束日期
        <input v-model="draft.endDate" data-testid="event-end" type="date" :min="draft.startDate" required>
      </label>
      <label>
        标记颜色
        <input v-model="draft.color" data-testid="event-color" type="color">
      </label>
      <label class="event-description-field">
        简短说明
        <textarea v-model="draft.description" data-testid="event-description" rows="2" placeholder="记录活动内容、停业原因或版本变化" />
      </label>
      <fieldset v-if="!metricId && metrics.length" class="event-metrics">
        <legend>关联指标</legend>
        <label v-for="metric in metrics" :key="metric.id">
          <input v-model="draft.metricIds" type="checkbox" :value="metric.id">
          {{ metric.label }}
        </label>
        <p>未勾选时显示在全部指标上。起止日期相同会显示单日标记。</p>
      </fieldset>
      <p v-if="error" class="event-error" role="alert">{{ error }}</p>
      <div class="event-form-actions">
        <button type="submit" data-testid="event-save">保存事件</button>
        <button type="button" @click="editing = false">取消</button>
      </div>
    </form>

    <ul v-if="visibleEvents.length" class="event-list">
      <li v-for="event in sortedEvents" :key="event.id" data-testid="business-event-item" :data-event-id="event.id">
        <span class="event-color" :style="{ backgroundColor: event.color }" aria-hidden="true" />
        <div class="event-content">
          <strong>{{ event.title }}</strong>
          <span class="event-dates">{{ event.startDate }}<template v-if="event.endDate !== event.startDate"> 至 {{ event.endDate }}</template></span>
          <p v-if="event.description">{{ event.description }}</p>
          <small>{{ metricNames(event) }}</small>
        </div>
        <div class="event-item-actions">
          <button type="button" @click="emit('locate', event)">定位日期</button>
          <button type="button" @click="editEvent(event)">编辑</button>
          <button type="button" @click="removeEvent(event.id)">删除</button>
        </div>
      </li>
    </ul>
    <p v-else-if="!editing" class="event-empty">{{ metricId ? '为此指标添加促销、停业或发布事件，复盘同期变化。' : '添加促销、停业或发布事件，复盘同期指标变化。' }}</p>
    <p v-if="status" class="event-status" role="status">{{ status }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, reactive, ref } from 'vue'
import { validateBusinessEvent, type BusinessEvent, type BusinessEventState } from './events'

const props = defineProps<{
  modelValue: BusinessEventState
  metrics: { id: string; label: string }[]
  metricId?: string
  defaultDate?: string
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: BusinessEventState): void
  (event: 'locate', value: BusinessEvent): void
}>()

const editing = ref(false)
const error = ref('')
const status = ref('')
const titleInput = ref<HTMLInputElement | null>(null)
const draft = reactive<BusinessEvent>({ id: '', title: '', startDate: '', endDate: '', color: '#f59e0b', description: '', metricIds: [] })
const previousStartDate = ref('')
const visibleEvents = computed(() => props.metricId
  ? props.modelValue.events.filter(event => event.metricIds.length === 0 || event.metricIds.includes(props.metricId!))
  : props.modelValue.events)
const sortedEvents = computed(() => [...visibleEvents.value].sort((a, b) => a.startDate.localeCompare(b.startDate)))

function focusTitle() {
  void nextTick(() => titleInput.value?.focus())
}

function addEvent() {
  const date = props.defaultDate || new Date().toISOString().slice(0, 10)
  Object.assign(draft, { id: '', title: '', startDate: date, endDate: date, color: '#f59e0b', description: '', metricIds: props.metricId ? [props.metricId] : [] })
  previousStartDate.value = date
  error.value = ''
  status.value = ''
  editing.value = true
  focusTitle()
}

function editEvent(event: BusinessEvent) {
  Object.assign(draft, { ...event, metricIds: [...event.metricIds] })
  previousStartDate.value = event.startDate
  error.value = ''
  status.value = ''
  editing.value = true
  focusTitle()
}

function updateStartDate() {
  if (draft.endDate === previousStartDate.value) draft.endDate = draft.startDate
  previousStartDate.value = draft.startDate
}

function saveEvent() {
  error.value = validateBusinessEvent(draft)
  if (error.value) return
  const existingEvent = draft.id ? props.modelValue.events.find(item => item.id === draft.id) : undefined
  const event: BusinessEvent = {
    ...draft,
    id: draft.id || globalThis.crypto.randomUUID(),
    title: draft.title.trim(),
    description: draft.description.trim(),
    metricIds: props.metricId
      ? [...(existingEvent?.metricIds ?? [props.metricId])]
      : [...draft.metricIds]
  }
  const events = props.modelValue.events.filter(item => item.id !== event.id)
  emit('update:modelValue', { ...props.modelValue, events: [...events, event] })
  editing.value = false
  status.value = draft.id ? '事件已更新。' : '事件已添加。'
}

function removeEvent(id: string) {
  const target = props.modelValue.events.find(event => event.id === id)
  if (!target) return

  if (props.metricId) {
    const metricIds = target.metricIds.length
      ? target.metricIds.filter(metricId => metricId !== props.metricId)
      : [...new Set([
          ...props.metrics.map(metric => metric.id),
          ...props.modelValue.events.flatMap(event => event.metricIds),
          props.metricId
        ])].filter(metricId => metricId !== props.metricId)
    const events = metricIds.length
      ? props.modelValue.events.map(event => event.id === id ? { ...event, metricIds } : event)
      : props.modelValue.events.filter(event => event.id !== id)
    emit('update:modelValue', { ...props.modelValue, events })
    if (draft.id === id) editing.value = false
    status.value = metricIds.length ? '事件已从此指标移除。' : '事件已删除。'
    return
  }

  emit('update:modelValue', { ...props.modelValue, events: props.modelValue.events.filter(event => event.id !== id) })
  if (draft.id === id) editing.value = false
  status.value = '事件已删除。'
}

function toggleHidden(event: Event) {
  emit('update:modelValue', { ...props.modelValue, hidden: (event.target as HTMLInputElement).checked })
}

function metricNames(event: BusinessEvent) {
  return event.metricIds.length ? event.metricIds.map(id => props.metrics.find(metric => metric.id === id)?.label ?? id).join('、') : '全部指标'
}

defineExpose({ addEvent, editEvent })
</script>

<style scoped>
.business-event-editor { padding:14px; border:1px solid var(--border-panel); border-radius:10px; background:var(--bg-subtle); }
.event-header,.event-actions,.event-item-actions,.event-form-actions { display:flex; align-items:center; gap:8px; flex-wrap:wrap; }
.event-header { justify-content:space-between; }
.event-header h3 { margin:0; font-size:14px; }
button { padding:6px 10px; border:1px solid var(--border-panel); border-radius:6px; background:var(--bg-panel); color:var(--text-primary); font:inherit; font-size:12px; cursor:pointer; }
button:hover { border-color:var(--accent-primary); }
.event-visibility { display:flex; align-items:center; gap:5px; font-size:12px; }
.event-form { display:grid; grid-template-columns:2fr 1fr 1fr auto; gap:12px; margin-top:14px; }
.event-form > label { display:grid; align-content:start; gap:5px; color:var(--text-secondary); font-size:12px; }
.event-form input:not([type=checkbox]),textarea { box-sizing:border-box; width:100%; min-width:0; padding:7px; border:1px solid var(--border-panel); border-radius:6px; background:var(--bg-panel); color:var(--text-primary); font:inherit; color-scheme:dark light; }
.event-form input[type=color] { width:58px; height:34px; padding:3px; }
.event-description-field,.event-metrics,.event-error,.event-form-actions { grid-column:1 / -1; }
textarea { resize:vertical; }
.event-metrics { display:flex; flex-wrap:wrap; align-items:center; gap:8px 14px; margin:0; padding:8px 10px; border:1px solid var(--border-panel); border-radius:6px; font-size:12px; }
.event-metrics label { display:flex; align-items:center; gap:4px; }
.event-metrics p { flex-basis:100%; margin:0; color:var(--text-muted); }
.event-error { margin:0; color:var(--accent-warning); font-size:12px; }
.event-list { display:grid; gap:8px; margin:12px 0 0; padding:0; list-style:none; }
.event-list li { display:flex; align-items:flex-start; gap:9px; padding-top:10px; border-top:1px solid var(--border-panel); }
.event-color { flex:none; width:9px; height:9px; margin-top:4px; border-radius:50%; }
.event-content { flex:1; min-width:0; overflow-wrap:anywhere; font-size:12px; }
.event-content strong { margin-right:10px; }
.event-dates,.event-content small { color:var(--text-muted); }
.event-content p { margin:5px 0; white-space:pre-wrap; color:var(--text-secondary); }
.event-item-actions { flex:none; }
.event-empty,.event-status { margin:12px 0 0; font-size:12px; color:var(--text-muted); }
@media (max-width:700px) { .event-form { grid-template-columns:1fr 1fr; } .event-title-field { grid-column:1 / -1; } .event-list li { flex-wrap:wrap; } .event-item-actions { margin-left:18px; } }
</style>
