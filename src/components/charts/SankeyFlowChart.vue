<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FlowLink } from '../../types/dashboard'
import { downstream, sankeyRibbons } from '../../utils/geometry'
import AdvancedFrame from './AdvancedFrame.vue'
const props = defineProps<{ links: FlowLink[] }>()
const layout = computed(() => sankeyRibbons(props.links))
const selected = ref<FlowLink>()
const hovered = ref<FlowLink>()
const active = computed(() => hovered.value ?? selected.value)
const path = computed(() => active.value && downstream(active.value.to, props.links))
const label = (l: FlowLink) => `${l.from} → ${l.to}: ${l.weight.toLocaleString()}`
</script>
<template>
  <AdvancedFrame title="Flow routing · Sankey" :detail="active && label(active)">
    <svg viewBox="0 0 600 240" aria-label="Sankey routing diagram">
      <path v-for="(l,i) in layout.ribbons" :key="i" :d="l.path" class="mark"
        :class="{dimmed: active && !(l.from === active.from && l.to === active.to) && !path?.has(l.from)}"
        fill="var(--accent-primary)" fill-opacity=".56" tabindex="0" role="button" :aria-label="label(l)"
        @mouseenter="hovered=l" @mouseleave="hovered=undefined" @focus="hovered=l" @blur="hovered=undefined"
        @click="selected=l" @keydown.enter.prevent="selected=l"><title>{{ label(l) }}</title></path>
      <g v-for="[id,n] of layout.nodes" :key="id">
        <rect :x="n.x-5" :y="n.y-(layout.heights.get(id) ?? 3)/2" width="10" :height="layout.heights.get(id)" rx="3" fill="var(--accent-secondary)" />
        <text :x="n.x" :y="n.y-(layout.heights.get(id) ?? 3)/2-5" text-anchor="middle">{{ id }}</text>
      </g>
    </svg>
  </AdvancedFrame>
</template>
