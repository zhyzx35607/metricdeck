import { onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'

export function useDashboardDisplayMode() {
  const isDisplayMode = ref(false)
  const target = shallowRef<HTMLElement | null>(null)
  const rootClass = 'dashboard-display-mode'

  const setDisplayMode = (active: boolean) => {
    isDisplayMode.value = active
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle(rootClass, active)
    }
  }

  const enter = async (element: HTMLElement) => {
    target.value = element
    setDisplayMode(true)

    if (element.requestFullscreen) {
      try {
        await element.requestFullscreen()
      } catch {
        // Keep the in-page display mode available when fullscreen is denied.
      }
    }
  }

  const exit = async () => {
    if (typeof document !== 'undefined' && document.fullscreenElement === target.value && document.exitFullscreen) {
      try {
        await document.exitFullscreen()
      } catch {
        // The local display state still needs to return to the normal page.
      }
    }

    setDisplayMode(false)
    target.value = null
  }

  const syncFullscreen = () => {
    if (!target.value) return

    if (document.fullscreenElement === target.value) {
      setDisplayMode(true)
    } else if (isDisplayMode.value) {
      setDisplayMode(false)
      target.value = null
    }
  }

  const handleKeydown = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && isDisplayMode.value) void exit()
  }

  onMounted(() => {
    document.addEventListener('fullscreenchange', syncFullscreen)
    document.addEventListener('keydown', handleKeydown)
  })

  onBeforeUnmount(() => {
    document.removeEventListener('fullscreenchange', syncFullscreen)
    document.removeEventListener('keydown', handleKeydown)
    document.documentElement.classList.remove(rootClass)
  })

  return { isDisplayMode, enter, exit }
}
