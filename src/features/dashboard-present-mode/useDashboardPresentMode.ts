import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'

interface CardState {
  element: HTMLElement
  hidden: boolean
}

export function useDashboardPresentMode(
  root: Ref<HTMLElement | null>,
  isActive: Ref<boolean>
) {
  const autoplayIntervalMs = 6000
  const activeCardIndex = ref(0)
  const isAutoPlaying = ref(false)
  const cards = ref<CardState[]>([])
  let observer: MutationObserver | null = null
  let autoplayTimer: ReturnType<typeof setInterval> | null = null

  const cardCount = computed(() => cards.value.filter(card => !card.hidden).length)
  const position = computed(() => {
    const count = cardCount.value
    if (!count) return '0 / 0'
    const index = Math.min(activeCardIndex.value, count - 1)
    return `${index + 1} / ${count}`
  })

  function captureCards(): void {
    const visibleCards = cards.value.filter(card => !card.hidden)
    const previouslyActiveElement = visibleCards[activeCardIndex.value]?.element
    const currentElements = Array.from(root.value?.querySelectorAll<HTMLElement>('[data-present-card]') ?? [])
    const previousStates = new Map(cards.value.map(card => [card.element, card]))
    cards.value = currentElements.map(element => previousStates.get(element) ?? ({
      element,
      hidden: element.hidden
    }))
    const currentVisibleCards = cards.value.filter(card => !card.hidden)
    const activeIndex = previouslyActiveElement
      ? currentVisibleCards.findIndex(card => card.element === previouslyActiveElement)
      : -1
    activeCardIndex.value = activeIndex >= 0
      ? activeIndex
      : Math.min(activeCardIndex.value, Math.max(0, currentVisibleCards.length - 1))
    applyActiveCard()
  }

  function applyActiveCard(): void {
    const visibleCards = cards.value.filter(card => !card.hidden)
    const activeIndex = visibleCards.length
      ? (activeCardIndex.value + visibleCards.length) % visibleCards.length
      : -1
    let visibleIndex = 0

    for (const card of cards.value) {
      if (card.hidden) continue
      const isCurrent = visibleIndex === activeIndex
      visibleIndex += 1
      card.element.hidden = !isCurrent
      card.element.toggleAttribute('data-present-card-active', isCurrent)
    }
  }

  function setCardIndex(index: number): void {
    if (!isActive.value || !cardCount.value) return
    activeCardIndex.value = (index + cardCount.value) % cardCount.value
    applyActiveCard()
  }

  function previous(): void {
    setCardIndex(activeCardIndex.value - 1)
  }

  function next(): void {
    setCardIndex(activeCardIndex.value + 1)
  }

  function stopAutoplay(): void {
    if (autoplayTimer !== null) {
      clearInterval(autoplayTimer)
      autoplayTimer = null
    }
    isAutoPlaying.value = false
  }

  function toggleAutoplay(): void {
    if (isAutoPlaying.value) {
      stopAutoplay()
      return
    }

    if (!isActive.value || cardCount.value < 2) return
    isAutoPlaying.value = true
    autoplayTimer = setInterval(next, autoplayIntervalMs)
  }

  function restoreCards(): void {
    observer?.disconnect()
    observer = null
    for (const card of cards.value) {
      card.element.hidden = card.hidden
      card.element.removeAttribute('data-present-card-active')
    }
    cards.value = []
    activeCardIndex.value = 0
  }

  function handleKeydown(event: KeyboardEvent): void {
    if (!isActive.value || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isEditableTarget(event.target)) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      previous()
    } else if (event.key === 'ArrowRight') {
      event.preventDefault()
      next()
    }
  }

  watch(isActive, active => {
    if (!active) {
      stopAutoplay()
      restoreCards()
      if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKeydown)
      return
    }

    activeCardIndex.value = 0
    captureCards()
    if (root.value && typeof MutationObserver !== 'undefined') {
      observer = new MutationObserver(captureCards)
      observer.observe(root.value, { childList: true, subtree: true })
    }
    if (typeof window !== 'undefined') window.addEventListener('keydown', handleKeydown)
  }, { flush: 'post' })

  onBeforeUnmount(() => {
    stopAutoplay()
    restoreCards()
    if (typeof window !== 'undefined') window.removeEventListener('keydown', handleKeydown)
  })

  return { activeCardIndex, cardCount, position, isAutoPlaying, setCardIndex, previous, next, toggleAutoplay }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  return target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]') !== null
}
