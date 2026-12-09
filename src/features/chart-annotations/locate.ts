import { isBusinessEventDate } from '../business-event-annotations/events'

export function businessEventTrendCoversRange<T extends { timestamp: string }>(
  points: readonly T[],
  startDate: string,
  endDate: string
): boolean {
  const dates = points.flatMap(point => {
    const date = point.timestamp.slice(0, 10)
    return isBusinessEventDate(date) ? [date] : []
  })
  if (!dates.length) return false

  const firstDate = dates.reduce((first, date) => date < first ? date : first)
  const lastDate = dates.reduce((last, date) => date > last ? date : last)
  return endDate >= firstDate && startDate <= lastDate
}

export function businessEventTrendWindow<T extends { timestamp: string }>(
  points: readonly T[],
  startDate: string,
  endDate: string
): T[] {
  const dates = points.flatMap(point => {
    const date = point.timestamp.slice(0, 10)
    return isBusinessEventDate(date) ? [date] : []
  })
  const timelineDates = [...new Set(dates)].sort()
  if (!timelineDates.length) return [...points]

  const eventDates = timelineDates.filter(date => date >= startDate && date <= endDate)
  const before = [...timelineDates].reverse().find(date => date < startDate)
  const after = timelineDates.find(date => date > endDate)
  const visibleDates = new Set([
    ...(before ? [before] : []),
    ...eventDates,
    ...(after ? [after] : [])
  ])

  if (!visibleDates.size) return [...points]

  const isAscending = dates.every((date, index) => index === 0 || dates[index - 1]! <= date)
  const isDescending = dates.every((date, index) => index === 0 || dates[index - 1]! >= date)
  if (!isAscending && !isDescending) {
    return points
      .filter(point => visibleDates.has(point.timestamp.slice(0, 10)))
      .sort((left, right) => left.timestamp.localeCompare(right.timestamp))
  }

  const visibleIndices = points.flatMap((point, index) => {
    const date = point.timestamp.slice(0, 10)
    return visibleDates.has(date) ? [index] : []
  })
  if (!visibleIndices.length) return [...points]

  let firstIndex = points.length
  let lastIndex = -1
  for (const index of visibleIndices) {
    firstIndex = Math.min(firstIndex, index)
    lastIndex = Math.max(lastIndex, index)
  }
  return points.slice(firstIndex, lastIndex + 1)
}
