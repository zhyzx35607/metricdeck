import { describe, expect, it } from 'vitest'
import { indexTrendSeries, type IndexedTrendSeries } from '../src/features/indexed-trends/calculations'

describe('相对走势计算', () => {
  it('使用共同基准日归一不同单位的指标并保留原始值', () => {
    const series: IndexedTrendSeries[] = [
      {
        id: 'views',
        label: '浏览量',
        unit: '次',
        observations: [
          { date: '2026-12-10', value: 1000 },
          { date: '2026-12-11', value: 1200 }
        ]
      },
      {
        id: 'orders',
        label: '订单量',
        unit: '单',
        observations: [
          { date: '2026-12-10', value: 10 },
          { date: '2026-12-11', value: 8 }
        ]
      }
    ]

    const result = indexTrendSeries(series, '2026-12-10')

    expect(result.dates).toEqual(['2026-12-10', '2026-12-11'])
    expect(result.series[0]?.points).toEqual([
      { date: '2026-12-10', value: 100, originalValue: 1000 },
      { date: '2026-12-11', value: 120, originalValue: 1200 }
    ])
    expect(result.series[1]?.points).toEqual([
      { date: '2026-12-10', value: 100, originalValue: 10 },
      { date: '2026-12-11', value: 80, originalValue: 8 }
    ])

    const staggered = indexTrendSeries([
      {
        id: 'views', label: '浏览量', unit: '次',
        observations: [
          { date: '2026-12-10', value: 900 },
          { date: '2026-12-11', value: 1000 },
          { date: '2026-12-12', value: 1200 }
        ]
      },
      {
        id: 'orders', label: '订单量', unit: '单',
        observations: [
          { date: '2026-12-11', value: 10 },
          { date: '2026-12-12', value: 8 }
        ]
      },
      {
        id: 'zero-base', label: '零基准', unit: '次',
        observations: [
          { date: '2026-12-11', value: 0 },
          { date: '2026-12-12', value: 4 }
        ]
      }
    ])

    expect(staggered.baselineDate).toBe('2026-12-11')
    expect(staggered.series.map(({ points }) => points[1]?.value)).toEqual([100, 100, null])
    expect(staggered.series[1]?.points[0]).toEqual({ date: '2026-12-10', value: null, originalValue: null })
    expect(staggered.series[2]?.unavailableReason).toBe('基准值为零，无法比较')
  })

  it('基准值为零或基准日数据缺失时说明原因并清空该序列走势', () => {
    const result = indexTrendSeries([
      {
        id: 'zero-base', label: '零基准', unit: '次',
        observations: [{ date: '2026-12-10', value: 0 }, { date: '2026-12-11', value: 12 }]
      },
      {
        id: 'missing-base', label: '缺失基准', unit: '单',
        observations: [{ date: '2026-12-11', value: 4 }]
      }
    ], '2026-12-10')

    expect(result.baselineDate).toBe('2026-12-10')
    expect(result.series[0]).toMatchObject({
      baselineValue: 0,
      unavailableReason: '基准值为零，无法比较',
      points: [
        { date: '2026-12-10', value: null, originalValue: 0 },
        { date: '2026-12-11', value: null, originalValue: 12 }
      ]
    })
    expect(result.series[1]).toMatchObject({
      baselineValue: null,
      unavailableReason: '基准日缺少有效数据，无法比较',
      points: [
        { date: '2026-12-10', value: null, originalValue: null },
        { date: '2026-12-11', value: null, originalValue: 4 }
      ]
    })

    const disjoint = indexTrendSeries([
      { id: 'first', label: '先开始', unit: '次', observations: [{ date: '2026-12-10', value: 3 }] },
      { id: 'later', label: '后开始', unit: '单', observations: [{ date: '2026-12-11', value: 4 }] }
    ])
    expect(disjoint.baselineDate).toBe('2026-12-10')
    expect(disjoint.series[1]?.unavailableReason).toBe('基准日缺少有效数据，无法比较')
    expect(disjoint.series[1]?.points.every(({ value }) => value === null)).toBe(true)
  })

  it('自动基准跳过缺失和非有限观测，但不回避零基准', () => {
    const result = indexTrendSeries([
      {
        id: 'views', label: '浏览量', unit: '次',
        observations: [
          { date: '2026-12-10', value: 1000 },
          { date: '2026-12-11', value: Infinity },
          { date: '2026-12-12', value: null },
          { date: '2026-12-13', value: 1200 },
          { date: '2026-12-14', value: 1440 }
        ]
      },
      {
        id: 'orders', label: '订单量', unit: '单',
        observations: [
          { date: '2026-12-11', value: 10 },
          { date: '2026-12-12', value: 9 },
          { date: '2026-12-13', value: 0 },
          { date: '2026-12-14', value: 8 }
        ]
      }
    ])

    expect(result.baselineDate).toBe('2026-12-13')
    expect(result.series[0]?.points.slice(-2).map(({ value }) => value)).toEqual([100, 120])
    expect(result.series[1]?.unavailableReason).toBe('基准值为零，无法比较')
    expect(result.series[1]?.points.every(({ value }) => value === null)).toBe(true)
  })
})
