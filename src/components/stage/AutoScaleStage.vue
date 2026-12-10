<template>
  <div
    ref="viewportRef"
    class="stage-viewport"
    :class="[`mode-${mode}`, { 'is-fullscreen': isFullscreen }]"
    data-testid="auto-scale-viewport"
  >
    <div class="stage-canvas" :style="stageStyle" data-testid="auto-scale-canvas">
      <slot :transform="transform" :is-fullscreen="isFullscreen" :toggle-fullscreen="toggleFullscreen" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { ScaleMode } from '../../types/dashboard'
import { computeStageTransform } from '../../utils/scale'

const props = withDefaults(
  defineProps<{
    designWidth?: number
    designHeight?: number
    mode?: ScaleMode
    enableShortcut?: boolean
  }>(),
  {
    designWidth: 1920,
    designHeight: 1080,
    mode: 'fit',
    enableShortcut: true
  }
)

const emit = defineEmits<{
  (e: 'fullscreen-change', active: boolean): void
}>()

const viewportRef = ref<HTMLElement | null>(null)
const viewportWidth = ref<number>(typeof window !== 'undefined' ? window.innerWidth : 1920)
const viewportHeight = ref<number>(typeof window !== 'undefined' ? window.innerHeight : 1080)
const isFullscreen = ref(false)

let resizeObserver: ResizeObserver | null = null

function measureViewport(): void {
  if (viewportRef.value) {
    const rect = viewportRef.value.getBoundingClientRect()
    if (rect.width > 0 && rect.height > 0) {
      viewportWidth.value = rect.width
      viewportHeight.value = rect.height
      return
    }
  }
  if (typeof window !== 'undefined') {
    viewportWidth.value = window.innerWidth || props.designWidth
    viewportHeight.value = window.innerHeight || props.designHeight
  }
}

const transform = computed(() =>
  computeStageTransform(
    viewportWidth.value,
    viewportHeight.value,
    props.mode,
    props.designWidth,
    props.designHeight
  )
)

const stageStyle = computed(() => {
  const t = transform.value
  if (t.mode === 'scroll') {
    return {
      width: `${t.width}px`,
      height: `${t.height}px`,
      transform: `scale(${t.scaleX})`,
      transformOrigin: 'top left',
      marginBottom: `${Math.round(t.height * (t.scaleY - 1))}px`
    }
  }
  return {
    width: `${t.width}px`,
    height: `${t.height}px`,
    transform: `translate(${t.offsetX}px, ${t.offsetY}px) scale(${t.scaleX}, ${t.scaleY})`,
    transformOrigin: 'top left'
  }
})

async function toggleFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return
  if (!document.fullscreenElement && isFullscreen.value) {
    isFullscreen.value = false
    emit('fullscreen-change', false)
    return
  }
  try {
    if (!document.fullscreenElement) {
      const requestFullscreen = document.documentElement.requestFullscreen
      if (!requestFullscreen) {
        isFullscreen.value = true
        emit('fullscreen-change', true)
        return
      }
      await requestFullscreen.call(document.documentElement)
    } else {
      await document.exitFullscreen?.()
    }
  } catch {
    // Fullscreen API may be restricted in headless test environments
    isFullscreen.value = !isFullscreen.value
    emit('fullscreen-change', isFullscreen.value)
  }
}

function handleFullscreenEvent(): void {
  if (typeof document === 'undefined') return
  isFullscreen.value = Boolean(document.fullscreenElement)
  emit('fullscreen-change', isFullscreen.value)
  measureViewport()
}

function handleKeydown(event: KeyboardEvent): void {
  if (!props.enableShortcut) return
  const target = event.target as HTMLElement | null
  const tag = target?.tagName?.toLowerCase()
  if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
    return
  }
  if (event.key.toLowerCase() === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey) {
    event.preventDefault()
    void toggleFullscreen()
  }
}

onMounted(() => {
  measureViewport()
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', measureViewport)
    window.addEventListener('keydown', handleKeydown)
    document.addEventListener('fullscreenchange', handleFullscreenEvent)
  }
  if (typeof ResizeObserver !== 'undefined' && viewportRef.value) {
    resizeObserver = new ResizeObserver(() => measureViewport())
    resizeObserver.observe(viewportRef.value)
  }
})

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', measureViewport)
    window.removeEventListener('keydown', handleKeydown)
    document.removeEventListener('fullscreenchange', handleFullscreenEvent)
  }
  resizeObserver?.disconnect()
})

defineExpose({
  toggleFullscreen,
  transform
})
</script>

<style scoped>
.stage-viewport {
  position: relative;
  width: 100vw;
  height: 100vh;
  background: var(--bg-canvas);
  overflow: hidden;
  user-select: none;
}

.stage-viewport.mode-scroll {
  overflow-x: hidden;
  overflow-y: auto;
}

.stage-canvas {
  position: relative;
  background: var(--bg-stage);
  background-image: var(--bg-stage-radial);
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
  will-change: transform;
  box-shadow: 0 0 80px rgba(0, 0, 0, 0.45);
}
</style>
