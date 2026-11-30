<script setup lang="ts">
import { computed, ref } from 'vue'
import type { ServiceNode, FlowLink } from '../../types/dashboard'
import { downstream, layeredNodes } from '../../utils/geometry'
import AdvancedFrame from './AdvancedFrame.vue'
const props = defineProps<{ nodes: ServiceNode[]; edges: FlowLink[] }>()
const layout = computed(() => layeredNodes(props.nodes.map(n=>n.id),props.edges))
const hover = ref(''), selection = ref('')
const active = computed(() => hover.value || selection.value)
const path = computed(() => downstream(active.value,props.edges))
const health = computed(() => props.nodes.find(n=>n.id===active.value)?.health)
const edges = computed(() => props.edges.flatMap(e=>{
  const a=layout.value.get(e.from), b=layout.value.get(e.to)
  return a && b ? [{...e, d: e.from===e.to ? `M${a.x},${a.y} c45,-40 45,40 0,0` : `M${a.x},${a.y} Q${(a.x+b.x)/2+20},${(a.y+b.y)/2-20} ${b.x},${b.y}` }] : []
}))
</script>
<template>
  <AdvancedFrame title="Service topology" :detail="active ? `${active} · ${health}% health · ${path.size-1} downstream` : undefined">
    <svg viewBox="0 0 600 240" aria-label="Service dependency topology">
      <g v-for="(e,i) in edges" :key="i" :class="{dimmed:active && !path.has(e.from)}">
        <path :d="e.d" fill="none" :stroke="active && path.has(e.from) ? 'var(--accent-danger)' : 'var(--accent-secondary)'" stroke-width="2"/>
        <circle class="topology-particle" r="3" fill="var(--accent-primary)"><animateMotion :path="e.d" :dur="`${1.6+i*.2}s`" repeatCount="indefinite"/></circle>
      </g>
      <g v-for="n in nodes" :key="n.id" :transform="`translate(${layout.get(n.id)?.x},${layout.get(n.id)?.y})`"
        :class="{dimmed:active && !path.has(n.id)}" class="mark" role="button" tabindex="0" :aria-label="`${n.id}: ${n.health}% health`"
        @focus="hover=n.id" @blur="hover=''" @mouseenter="hover=n.id" @mouseleave="hover=''"
        @click="selection=selection===n.id?'':n.id" @keydown.enter.prevent="selection=selection===n.id?'':n.id">
        <circle r="13" fill="var(--bg-panel)" :stroke="n.health<80?'var(--accent-danger)':n.health<95?'var(--accent-warning)':'var(--accent-success)'" stroke-width="3"/>
        <text y="30" text-anchor="middle">{{ n.id }}</text>
      </g>
    </svg>
  </AdvancedFrame>
</template>

<style scoped>
@media (prefers-reduced-motion: reduce) { .topology-particle { display:none; } }
</style>
<style scoped>
@media (prefers-reduced-motion: reduce) { .topology-particle { display:none; } }
</style>
