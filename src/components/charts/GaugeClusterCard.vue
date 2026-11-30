<script setup lang="ts">
import { computed, ref } from 'vue'
import type { GaugeReading } from '../../types/dashboard'
import AdvancedFrame from './AdvancedFrame.vue'
const props=defineProps<{ gauges: GaugeReading[] }>()
const hover=ref(''), selection=ref('')
const rings=computed(()=>props.gauges.slice(0,6).map((g,i)=>({...g,r:98-i*14})))
const label=(g:GaugeReading)=>`${g.name}: ${g.value}% · SLA ≥ ${g.threshold}% · ${g.value<g.threshold?'Below target':'Compliant'}`
</script>
<template>
  <AdvancedFrame title="SLA compliance · Multi-ring" :detail="hover || selection">
    <svg viewBox="0 0 600 240" aria-label="SLA gauge cluster">
      <g v-for="(g,i) in rings" :key="i" class="mark" role="button" tabindex="0" :aria-label="label(g)"
        @mouseenter="hover=label(g)" @mouseleave="hover=''" @focus="hover=label(g)" @blur="hover=''"
        @click="selection=label(g)" @keydown.enter.prevent="selection=label(g)">
        <circle cx="175" cy="120" :r="g.r" fill="none" stroke="var(--border-strong)" stroke-width="9"/>
        <circle cx="175" cy="120" :r="g.r" fill="none" stroke-width="9" pathLength="100" stroke-linecap="round"
          transform="rotate(-90 175 120)" :stroke-dasharray="`${Math.max(0,Math.min(100,g.value))} 100`"
          :stroke="g.value<g.threshold?'var(--accent-danger)':'var(--accent-success)'" :class="{breach:g.value<g.threshold}" />
        <text x="315" :y="62+i*23">{{ g.name }} · {{ g.value }}% / {{ g.threshold }}% SLA</text>
      </g>
    </svg>
  </AdvancedFrame>
</template>
<style scoped>
.breach { animation:breathe 1.8s ease-in-out infinite alternate; }
@keyframes breathe { to { opacity:.48; } }
</style>
