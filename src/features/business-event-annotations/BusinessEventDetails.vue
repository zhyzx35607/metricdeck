<template>
  <section v-if="event" class="business-event-details" data-testid="business-event-details" aria-live="polite" :style="{ '--event-color': event.color }">
    <div class="event-detail-heading">
      <h3>{{ event.title }}</h3>
      <button type="button" aria-label="关闭事件说明" @click="emit('close')">关闭</button>
    </div>
    <p class="event-detail-date">{{ event.startDate }}<template v-if="event.startDate !== event.endDate"> 至 {{ event.endDate }}（含起止日）</template></p>
    <p class="event-detail-description">{{ event.description || '暂无说明' }}</p>
  </section>
</template>

<script setup lang="ts">
import type { BusinessEvent } from './events'

defineProps<{ event: BusinessEvent | null }>()
const emit = defineEmits<{ close: [] }>()
</script>

<style scoped>
.business-event-details { padding: 12px 14px; border: 1px solid var(--csv-line, var(--border-panel)); border-left: 4px solid var(--event-color); border-radius: 8px; background: var(--csv-panel, var(--bg-panel)); color: var(--csv-text, var(--text-primary)); }
.event-detail-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.event-detail-heading h3 { margin: 0; font-size: 14px; }
.event-detail-heading button { padding: 3px 8px; border: 1px solid var(--csv-line, var(--border-panel)); border-radius: 4px; background: transparent; color: inherit; cursor: pointer; }
.event-detail-date { margin: 6px 0; color: var(--csv-muted, var(--text-secondary)); font-size: 12px; }
.event-detail-description { margin: 6px 0 0; font-size: 13px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
