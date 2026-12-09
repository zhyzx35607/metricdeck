import { describe, expect, it } from 'vitest'
import { normalizeBusinessEventState, validateBusinessEvent, type BusinessEvent } from '../src/features/business-event-annotations/events'
import { businessEventMarkers } from '../src/features/business-event-annotations/geometry'
import { businessEventTrendCoversRange, businessEventTrendWindow } from '../src/features/business-event-annotations/locate'
import { renderBusinessEventMarkers, renderBusinessEventSection } from '../src/features/business-event-annotations/export'

const events: BusinessEvent[] = [
  { id: 'sale', title: '夏季促销', startDate: '2026-06-02', endDate: '2026-06-04', color: '#f59e0b', description: '全店折扣', metricIds: ['revenue'] },
  { id: 'release', title: '版本发布', startDate: '2026-06-03', endDate: '2026-06-03', color: '#60a5fa', description: '', metricIds: [] }
]

describe('业务事件标记', () => {
  it('验证事件日期，并将含首尾日的区间与单日事件映射到趋势轴', () => {
    expect(validateBusinessEvent(events[0]!)).toBe('')
    expect(validateBusinessEvent({ ...events[0]!, endDate: '2026-02-30' })).toContain('有效')

    const points = Array.from({ length: 5 }, (_, index) => ({
      date: `2026-06-0${index + 1}`,
      x: 100 + index * 100
    }))
    const markers = businessEventMarkers(events, points, { left: 50, right: 550 }, ['revenue'])

    expect(markers).toHaveLength(2)
    expect(markers[0]).toMatchObject({ event: events[0], range: true, startX: 150, endX: 450 })
    expect(markers[1]).toMatchObject({ event: events[1], range: false, startX: 300, endX: 300 })
    expect(businessEventMarkers(events, points, { left: 50, right: 550 }, ['orders'])).toMatchObject([
      { event: events[1], range: false }
    ])
  })

  it('趋势日期倒序时仍将多日事件绘制为正宽度区间', () => {
    const reversedPoints = Array.from({ length: 5 }, (_, index) => ({
      date: `2026-06-0${5 - index}`,
      x: 100 + index * 100
    }))
    const [promotion] = businessEventMarkers([events[0]!], reversedPoints, { left: 50, right: 550 }, ['revenue'])

    expect(promotion).toMatchObject({ range: true, startX: 150, endX: 450 })
    expect(promotion!.endX - promotion!.startX).toBeGreaterThan(0)
  })

  it('按事件日期定位窗口，并保留升序或倒序趋势中的相邻观测点', () => {
    const points = Array.from({ length: 7 }, (_, index) => ({
      timestamp: `2026-06-0${index + 1}T00:00:00Z`,
      value: index + 1
    }))

    expect(businessEventTrendWindow(points, '2026-06-03', '2026-06-05').map(point => point.value))
      .toEqual([2, 3, 4, 5, 6])
    const reversed = [...points].reverse()
    expect(businessEventTrendCoversRange(reversed, '2026-06-03', '2026-06-05')).toBe(true)
    expect(businessEventTrendCoversRange(reversed, '2026-06-08', '2026-06-09')).toBe(false)
    expect(businessEventTrendWindow(reversed, '2026-06-03', '2026-06-05').map(point => point.value))
      .toEqual([6, 5, 4, 3, 2])

    const shuffled = [1, 5, 2, 3, 4, 6, 7].map((day, index) => ({
      timestamp: `2026-06-0${day}T00:00:00Z`,
      value: index + 1
    }))
    expect(businessEventTrendWindow(shuffled, '2026-06-03', '2026-06-04').map(point => point.value))
      .toEqual([3, 4, 5, 2])
  })

  it('按不规则观测日期的间隔插值缺失日期事件区间', () => {
    const sparsePoints = [
      { date: '2026-06-01', x: 100 },
      { date: '2026-06-11', x: 200 },
      { date: '2026-06-21', x: 300 }
    ]
    const promotion = { ...events[0]!, startDate: '2026-06-04', endDate: '2026-06-08' }
    const [marker] = businessEventMarkers([promotion], sparsePoints, { left: 50, right: 350 }, ['revenue'])

    expect(marker).toMatchObject({ range: true, startX: 125, endX: 175 })
  })

  it('清理无效持久化事件，并在离线导出中保留标记、说明和定位入口', () => {
    const state = normalizeBusinessEventState({ events: [...events, { ...events[0], id: 'sale', title: '重复' }, { ...events[1], id: 'bad', startDate: '2026-02-30' }], hidden: true })
    const points = Array.from({ length: 5 }, (_, index) => ({ date: `2026-06-0${index + 1}`, x: 100 + index * 100 }))
    const markup = renderBusinessEventMarkers(state, points, { left: 50, right: 550 }, { top: 20, bottom: 180 }, ['revenue'], 0)
    const section = renderBusinessEventSection(state, { revenue: '收入' })

    expect(state.events.map(event => event.id)).toEqual(['sale', 'release'])
    expect(markup).toContain('class="business-event-range"')
    expect(markup).toContain('class="business-event-day"')
    expect(markup).toContain('2026-06-02')
    expect(section).toContain('全店折扣')
    expect(section).toContain('定位到图中日期')
    expect(section).toContain('关联指标：收入')
  })
})
