<template>
  <g class="business-event-overlay" :class="{ 'business-events-hidden': hidden }" aria-label="业务事件标记">
    <g
      v-for="(marker, index) in markers"
      :key="marker.event.id"
      :data-business-event-id="marker.event.id"
      :data-start-date="marker.event.startDate"
      :data-end-date="marker.event.endDate"
      :data-event-kind="marker.range ? 'range' : 'day'"
      :aria-label="eventLabel(marker.event)"
      role="button"
      tabindex="0"
      class="business-event-marker"
      @click="emit('select', marker.event)"
      @pointermove="forwardTrendHover"
      @keydown.enter.prevent="emit('select', marker.event)"
      @keydown.space.prevent="emit('select', marker.event)"
    >
      <title>{{ eventLabel(marker.event) }}</title>
      <rect
        v-if="marker.range"
        :x="marker.startX"
        :y="top"
        :width="marker.endX - marker.startX"
        :height="bottom - top"
        :fill="marker.event.color"
        fill-opacity="0.13"
        pointer-events="all"
        data-testid="business-event-range"
      />
      <line
        v-else
        :x1="marker.startX"
        :x2="marker.startX"
        :y1="top"
        :y2="bottom"
        :stroke="marker.event.color"
        stroke-width="2"
        stroke-dasharray="4 3"
        class="business-event-line"
        data-testid="business-event-day"
      />
      <rect
        :x="labelX(marker.anchorX)"
        :y="top + index % 3 * 18"
        :width="labelWidth"
        height="16"
        rx="3"
        :fill="marker.event.color"
        fill-opacity="0.92"
        class="business-event-target"
      />
      <text
        :x="labelX(marker.anchorX) + 5"
        :y="top + index % 3 * 18 + 11"
        fill="#ffffff"
        font-size="10"
        font-weight="700"
        pointer-events="none"
      >{{ shortTitle(marker.event.title) }}</text>
    </g>
  </g>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { BusinessEvent } from '../business-event-annotations/events'
import { businessEventMarkers, type BusinessEventPoint } from './geometry'

const props = withDefaults(defineProps<{
  events: BusinessEvent[]
  points: BusinessEventPoint[]
  metricIds?: string[]
  hidden?: boolean
  left: number
  right: number
  top: number
  bottom: number
}>(), { metricIds: () => [], hidden: false })

const emit = defineEmits<{ select: [event: BusinessEvent] }>()
const markers = computed(() => businessEventMarkers(props.events, props.points, props, props.metricIds))
const labelWidth = computed(() => Math.min(112, props.right - props.left))

function forwardTrendHover(event: PointerEvent): void {
  const svg = (event.currentTarget as SVGGElement).ownerSVGElement
  if (!svg) return

  const screenMatrix = svg.getScreenCTM()
  if (!screenMatrix) return
  const pointer = svg.createSVGPoint()
  pointer.x = event.clientX
  pointer.y = event.clientY
  const pointerX = pointer.matrixTransform(screenMatrix.inverse()).x
  const hitColumns = Array.from(svg.querySelectorAll<SVGRectElement>('[data-testid="trend-hit-column"]'))
  const nearest = hitColumns.reduce<SVGRectElement | null>((closest, column) => {
    const center = Number(column.getAttribute('x')) + Number(column.getAttribute('width')) / 2
    if (!Number.isFinite(center)) return closest
    if (!closest) return column
    const closestCenter = Number(closest.getAttribute('x')) + Number(closest.getAttribute('width')) / 2
    return Math.abs(center - pointerX) < Math.abs(closestCenter - pointerX) ? column : closest
  }, null)

  nearest?.dispatchEvent(new MouseEvent('mouseenter'))
}

function labelX(anchor: number): number {
  return Math.max(props.left, Math.min(props.right - labelWidth.value, anchor - labelWidth.value / 2))
}

function shortTitle(title: string): string {
  return title.length > 10 ? `${title.slice(0, 9)}…` : title
}

function eventLabel(event: BusinessEvent): string {
  const date = event.startDate === event.endDate ? event.startDate : `${event.startDate} 至 ${event.endDate}`
  return `${event.title} · ${date}${event.description ? ` · ${event.description}` : ''}`
}
</script>

<style scoped>
.business-event-overlay { pointer-events: none; }
.business-events-hidden { display: none; }
.business-event-marker { outline: none; }
.business-event-target { pointer-events: all; cursor: pointer; }
.business-event-line { pointer-events: stroke; cursor: pointer; }
.business-event-marker:focus .business-event-target { stroke: var(--text-primary, #fff); stroke-width: 2; }
</style>
