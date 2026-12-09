import type { BusinessEvent } from '../business-event-annotations/events'

export interface BusinessEventPoint {
  date: string
  x: number
}

export interface BusinessEventMarker {
  event: BusinessEvent
  startX: number
  endX: number
  anchorX: number
  range: boolean
}

const dayMilliseconds = 86_400_000

function dayNumber(value: string): number | null {
  const date = value.slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null
  const timestamp = Date.parse(`${date}T00:00:00Z`)
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date
    ? timestamp / dayMilliseconds
    : null
}

export function businessEventMarkers(
  events: readonly BusinessEvent[],
  points: readonly BusinessEventPoint[],
  bounds: { left: number; right: number },
  metricIds: readonly string[] = []
): BusinessEventMarker[] {
  const datedPoints = points.flatMap(point => {
    const day = dayNumber(point.date)
    return day === null || !Number.isFinite(point.x) ? [] : [{ day, x: point.x }]
  }).sort((a, b) => a.day - b.day)
  if (!datedPoints.length) return []

  // 同一天的多个时点共用当日中心，避免把日历事件误投到小时轴。
  const days = Array.from(new Set(datedPoints.map(point => point.day))).map(day => {
    const sameDay = datedPoints.filter(point => point.day === day)
    return { day, x: sameDay.reduce((total, point) => total + point.x, 0) / sameDay.length }
  })
  const first = days[0]!
  const last = days.at(-1)!
  const clip = (x: number) => Math.min(bounds.right, Math.max(bounds.left, x))

  function dateX(day: number): number {
    if (days.length === 1) return first.x
    const nextIndex = days.findIndex(point => point.day >= day)
    const rightIndex = nextIndex <= 0 ? 1 : nextIndex
    const right = nextIndex === -1 ? last : days[rightIndex]!
    const left = nextIndex === -1 ? days.at(-2)! : days[rightIndex - 1]!
    return clip(left.x + (day - left.day) / (right.day - left.day) * (right.x - left.x))
  }

  return events.flatMap(event => {
    if (event.metricIds.length && metricIds.length && !event.metricIds.some(id => metricIds.includes(id))) return []
    const start = dayNumber(event.startDate)
    const end = dayNumber(event.endDate)
    if (start === null || end === null || end < start || end < first.day || start > last.day) return []
    const range = start !== end
    const firstX = range ? (days.length === 1 ? bounds.left : dateX(start - 0.5)) : dateX(start)
    const lastX = range ? (days.length === 1 ? bounds.right : dateX(end + 0.5)) : firstX
    // 趋势点允许按倒序传入；区间在反向 X 轴上仍需输出正宽度矩形。
    const startX = Math.min(firstX, lastX)
    const endX = Math.max(firstX, lastX)
    return [{ event, startX, endX, anchorX: range ? (startX + endX) / 2 : startX, range }]
  })
}
