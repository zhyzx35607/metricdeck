export interface BusinessEvent {
  id: string
  title: string
  startDate: string
  endDate: string
  color: string
  description: string
  metricIds: string[]
}

export interface BusinessEventState {
  events: BusinessEvent[]
  hidden: boolean
}

export function isBusinessEventDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function validateBusinessEvent(event: Pick<BusinessEvent, 'title' | 'startDate' | 'endDate' | 'color'>): string {
  if (!event.title.trim()) return '请填写事件标题。'
  if (!isBusinessEventDate(event.startDate) || !isBusinessEventDate(event.endDate)) return '请选择有效的开始和结束日期。'
  if (event.endDate < event.startDate) return '结束日期应与开始日期相同或晚于开始日期。'
  if (!/^#[\da-f]{6}$/i.test(event.color)) return '请选择有效的标记颜色。'
  return ''
}

export function normalizeBusinessEventState(value: unknown): BusinessEventState {
  if (!value || typeof value !== 'object') return { events: [], hidden: false }
  const state = value as Record<string, unknown>
  const events: BusinessEvent[] = []
  if (Array.isArray(state.events)) {
    for (const item of state.events) {
      if (!item || typeof item !== 'object') continue
      const event = item as Record<string, unknown>
      if (typeof event.id !== 'string' || !event.id ||
        typeof event.title !== 'string' || typeof event.startDate !== 'string' ||
        typeof event.endDate !== 'string' || typeof event.color !== 'string' ||
        events.some(existing => existing.id === event.id)) continue
      const candidate: BusinessEvent = {
        id: event.id,
        title: event.title.trim(),
        startDate: event.startDate,
        endDate: event.endDate,
        color: event.color,
        description: typeof event.description === 'string' ? event.description : '',
        metricIds: Array.isArray(event.metricIds) ? [...new Set(event.metricIds.filter((id): id is string => typeof id === 'string' && id.length > 0))] : []
      }
      if (!validateBusinessEvent(candidate)) events.push(candidate)
    }
  }
  return { events, hidden: state.hidden === true }
}

export function businessEventsForMetric(events: readonly BusinessEvent[], metricId: string): BusinessEvent[] {
  return events.filter(event => event.metricIds.length === 0 || event.metricIds.includes(metricId))
}
