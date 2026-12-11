<template>
  <details :data-testid="`dashboard-target-editor-${metricId}`" class="target-editor" @dragstart.stop>
    <summary>{{ target ? '编辑目标线' : '设置目标线' }}</summary>
    <form @submit.prevent="save">
      <label>目标值<input v-model="value" :data-testid="`dashboard-target-value-${metricId}`" type="number" step="any" required /></label>
      <label>达标方向<select v-model="direction" :data-testid="`dashboard-target-direction-${metricId}`"><option value="higher">越高越好（≥ 目标）</option><option value="lower">越低越好（≤ 目标）</option></select></label>
      <label>标线名称<input v-model="name" :data-testid="`dashboard-target-name-${metricId}`" type="text" maxlength="80" placeholder="目标线" /></label>
      <div class="target-actions">
        <button type="submit" :data-testid="`dashboard-target-save-${metricId}`" :disabled="!valid">保存目标线</button>
        <button v-if="target" type="button" :data-testid="`dashboard-target-clear-${metricId}`" @click="emit('save', null)">移除目标线</button>
      </div>
    </form>
  </details>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { MetricTarget } from './targets'

const props = defineProps<{ metricId: string; target?: MetricTarget }>()
const emit = defineEmits<{ save: [target: MetricTarget | null] }>()
const value = ref('')
const direction = ref<MetricTarget['direction']>('higher')
const name = ref('')
const valid = computed(() => String(value.value).trim() !== '' && Number.isFinite(Number(value.value)))
watch(() => props.target, target => {
  value.value = target ? String(target.value) : ''
  direction.value = target?.direction ?? 'higher'
  name.value = target?.name ?? ''
}, { immediate: true })

function save(): void {
  if (!valid.value) return
  emit('save', { value: Number(value.value), direction: direction.value, name: name.value.trim() || '目标线' })
}
</script>

<style scoped>
.target-editor { margin: 8px 0; color: var(--view-soft, #cbd5e1); font-size: 11px; cursor: auto; }
summary { width: fit-content; color: var(--view-accent, #818cf8); cursor: pointer; }
form { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-top: 10px; }
label { display: grid; gap: 4px; color: var(--view-muted, #94a3b8); font-size: 10px; }
input,select { box-sizing: border-box; width: 100%; min-width: 0; border: 1px solid var(--view-border, #334155); border-radius: 6px; padding: 7px; color: var(--view-soft, #cbd5e1); background: var(--view-raised, #172033); font: inherit; }
.target-actions { display: flex; flex-wrap: wrap; align-items: end; gap: 6px; }
button { border: 1px solid var(--view-border, #334155); border-radius: 6px; padding: 7px; color: var(--view-soft, #cbd5e1); background: var(--view-raised, #172033); font: inherit; cursor: pointer; }
button:disabled { opacity: .5; cursor: default; }
</style>
