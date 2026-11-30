<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import type { RadarSeries } from '../../types/dashboard'
import { radarPoints } from '../../utils/geometry'
import AdvancedFrame from './AdvancedFrame.vue'
const props = defineProps<{ dimensions: string[]; series: RadarSeries[] }>()
const target = computed(() => props.series.slice(0,5).map(s => props.dimensions.map((_,i) => s.values[i] ?? 0)))
const values = ref(target.value)
let frame = 0
watch(target, next => {
  cancelAnimationFrame(frame)
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { values.value = next; return }
  const previous = values.value, start = performance.now()
  function tick(time: number) {
    const t = Math.max(0, Math.min(1,(time-start)/300))
    values.value = next.map((s,i) => s.map((v,j) => (previous[i]?.[j] ?? 0)*(1-t)+v*t))
    if (t<1) frame=requestAnimationFrame(tick)
  }
  frame=requestAnimationFrame(tick)
})
onBeforeUnmount(() => cancelAnimationFrame(frame))
const polygon = (v: number[], radius?: number) => radarPoints(v,radius).map(p => `${p.x},${p.y}`).join(' ')
const axes = computed(() => props.dimensions.map(() => 100))
const hover = ref(''), selection = ref('')
</script>
<template>
  <AdvancedFrame title="Benchmark · Radar" :detail="hover || selection">
    <svg viewBox="0 0 600 240" aria-label="Radar benchmark scores">
      <polygon v-for="r in [22,44,66,88]" :key="r" :points="polygon(axes,r)" stroke="var(--border-strong)" fill="none"/>
      <line v-for="(p,i) in radarPoints(axes)" :key="i" x1="300" y1="120" :x2="p.x" :y2="p.y" stroke="var(--border-strong)"/>
      <text v-for="(p,i) in radarPoints(axes,105)" :key="i" :x="p.x" :y="p.y+4" text-anchor="middle">{{ dimensions[i] }}</text>
      <g v-for="(s,i) in series.slice(0,5)" :key="i">
        <polygon :points="polygon(values[i] ?? [])" :fill="s.color" fill-opacity=".13" :stroke="s.color" stroke-width="2"/>
        <text x="8" :y="22+i*19" :style="{fill:s.color}">{{ s.name }}</text>
        <circle v-for="(p,j) in radarPoints(values[i] ?? [])" :key="j" :cx="p.x" :cy="p.y" r="5" :fill="s.color"
          class="mark" tabindex="0" role="button" :aria-label="`${s.name} · ${dimensions[j]}: ${s.values[j] ?? 0}`"
          @focus="hover=`${s.name} · ${dimensions[j]}: ${s.values[j] ?? 0}`" @blur="hover=''"
          @mouseenter="hover=`${s.name} · ${dimensions[j]}: ${s.values[j] ?? 0}`" @mouseleave="hover=''"
          @click="selection=`${s.name} · ${dimensions[j]}: ${s.values[j] ?? 0}`" @keydown.enter.prevent="selection=hover" />
      </g>
    </svg>
  </AdvancedFrame>
</template>
