<script setup lang="ts">
import { computed, ref } from 'vue'
import type { TraceSpan } from '../../types/dashboard'
import { clipSpans } from '../../utils/geometry'
import AdvancedFrame from './AdvancedFrame.vue'
const props = withDefaults(defineProps<{ spans: TraceSpan[]; slowMs?: number }>(), { slowMs: 80 })
const zoom = ref(1), pan = ref(0), hover = ref(''), selected = ref('')
const origin = computed(() => Math.min(...props.spans.map(s=>s.start), props.spans[0]?.start ?? 0))
const extent = computed(() => Math.max(1, ...props.spans.map(s=>s.start+s.duration-origin.value)))
const start = computed(() => origin.value + extent.value * (1-1/zoom.value)*pan.value/100)
const end = computed(() => start.value + extent.value/zoom.value)
const timelineLabel = computed(() => `${start.value.toFixed(1)}–${end.value.toFixed(1)} ms`)
const marks = computed(() => clipSpans(props.spans,start.value,end.value,580))
const height = computed(() => Math.max(100,44+24*Math.max(0,...props.spans.map(s=>s.depth+1))))
const label = (s: TraceSpan) => `${s.name} · ${s.start.toFixed(2)} ms + ${s.duration.toFixed(2)} ms${s.duration>=props.slowMs?' · SLOW':''}`
</script>
<template>
  <AdvancedFrame title="Request traces · Flame" :detail="hover || selected || timelineLabel">
    <template #controls><div><label>Zoom <select v-model.number="zoom"><option v-for="z in [1,2,4,8]" :key="z" :value="z">{{ z }}×</option></select></label>
      <label> Pan <input v-model.number="pan" type="range" min="0" max="100" :disabled="zoom===1" /></label></div></template>
    <svg :viewBox="`0 0 600 ${height}`" aria-label="Request span timeline">
      <g v-for="(s,i) in marks" :key="i" class="mark" tabindex="0" role="button" :aria-label="label(s)"
        @mouseenter="hover=label(s)" @mouseleave="hover=''" @focus="hover=label(s)" @blur="hover=''"
        @click="selected=label(s)" @keydown.enter.prevent="selected=label(s)">
        <rect :x="10+s.x" :y="10+s.depth*24" :width="s.width" height="21" rx="3" :fill="s.duration>=slowMs?'var(--accent-danger)':'var(--accent-secondary)'" fill-opacity=".68"/>
        <text v-if="s.width > s.name.length*7+12" :x="15+s.x" :y="25+s.depth*24">{{ s.name }}</text>
      </g>
      <text v-for="i in 5" :key="i" :x="20+(i-1)*140" :y="height-10" :text-anchor="i===1?'start':i===5?'end':'middle'">{{ (start+(end-start)*(i-1)/4).toFixed(1) }} ms</text>
    </svg>
  </AdvancedFrame>
</template>
