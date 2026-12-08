<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Distribution } from '../../types/dashboard'
import { distributionStats } from '../../utils/geometry'
import AdvancedFrame from './AdvancedFrame.vue'
const props = defineProps<{ distributions: Distribution[] }>()
const stats=computed(()=>props.distributions.map(d=>({...distributionStats(d.samples),name:d.name})))
const x=(v:number)=>{
  const lo=Math.min(0,...stats.value.map(s=>s.min)), hi=Math.max(1,...stats.value.map(s=>s.max))
  return 108+(v-lo)/(hi-lo)*475
}
const height=computed(()=>Math.max(95,20+stats.value.length*61))
const hover=ref(''), selection=ref('')
const label=(s:ReturnType<typeof distributionStats> & {name:string})=>`${s.name} · ${([50,90,95,99] as const).map(p=>`第 ${p} 百分位 ${s[`p${p}`].toFixed(2)}`).join(' · ')}`
</script>
<template>
  <AdvancedFrame title="延迟百分位 · 箱线与小提琴图" :detail="hover || selection">
    <svg :viewBox="`0 0 600 ${height}`" aria-label="箱线图和小提琴图">
      <g v-for="(s,i) in stats" :key="i" :transform="`translate(0,${35+i*61})`" tabindex="0" role="button" class="mark" :aria-label="label(s)"
        @focus="hover=label(s)" @blur="hover=''" @mouseenter="hover=label(s)" @mouseleave="hover=''"
        @click="selection=label(s)" @keydown.enter.prevent="selection=label(s)">
        <text x="4" y="4">{{ s.name }}</text>
        <polygon :points="[...s.density.map(p=>`${x(p.value)},${p.density*42}`),...s.density.slice().reverse().map(p=>`${x(p.value)},${-p.density*42}`)].join(' ')" fill="var(--accent-secondary)" fill-opacity=".4"/>
        <line :x1="x(s.min)" :x2="x(s.max)" y1="0" y2="0" stroke="var(--text-secondary)"/>
        <rect :x="x(s.q1)" y="-9" :width="Math.max(1,x(s.q3)-x(s.q1))" height="18" fill="var(--accent-primary)" fill-opacity=".35" stroke="var(--accent-primary)"/>
        <line :x1="x(s.p50)" :x2="x(s.p50)" y1="-12" y2="12" stroke="var(--text-primary)"/>
        <circle v-for="p in [s.p90,s.p95,s.p99]" :key="p" :cx="x(p)" cy="0" r="3" fill="var(--accent-warning)"/>
      </g>
    </svg>
  </AdvancedFrame>
</template>
