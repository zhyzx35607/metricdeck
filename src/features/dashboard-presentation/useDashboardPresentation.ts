import { computed, onBeforeUnmount, watch, type Ref } from 'vue'
import type { DashboardView } from '../dashboard-views/views'

export function useDashboardPresentation(
  views: Ref<DashboardView[]>,
  activeViewId: Ref<string | null>,
  isActive: Ref<boolean>,
  selectView: (id: string) => void
) {
  const activeIndex = computed(() => views.value.findIndex(view => view.id === activeViewId.value))

  const previousViewId = computed(() => {
    const index = activeIndex.value
    if (index < 0 || !views.value.length) return null
    return views.value[(index - 1 + views.value.length) % views.value.length]?.id ?? null
  })

  const nextViewId = computed(() => {
    const index = activeIndex.value
    if (index < 0 || !views.value.length) return null
    return views.value[(index + 1) % views.value.length]?.id ?? null
  })

  function goPrevious(): void {
    if (previousViewId.value) selectView(previousViewId.value)
  }

  function goNext(): void {
    if (nextViewId.value) selectView(nextViewId.value)
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (
      !isActive.value ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      isEditableTarget(event.target)
    ) return

    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      goPrevious()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      goNext()
    }
  }

  watch(isActive, active => {
    if (typeof window === 'undefined') return
    if (active) {
      window.addEventListener('keydown', handleKeydown)
    } else {
      window.removeEventListener('keydown', handleKeydown)
    }
  }, { immediate: true })

  onBeforeUnmount(() => {
    if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKeydown)
  })

  return { previousViewId, nextViewId, goPrevious, goNext }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]') !== null
}
