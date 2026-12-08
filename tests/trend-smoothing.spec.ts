import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/features/csv-scorecards/data'
import { addMovingAverage, aggregateDailyTrend } from '../src/features/trend-smoothing/calculations'

describe('每日趋势与移动平均', () => {
  it('按日汇总求和或计数，并保留日期范围内的缺日', () => {
    const table = parseCsv([
      'date,orders,revenue',
      '2026-06-01,1,10',
      '2026-06-01,1,5',
      '2026-06-03,1,50'
    ].join('\n'))

    expect(aggregateDailyTrend(table, 'date', 'revenue', 'sum')).toEqual([
      { date: '2026-06-01', value: 15 },
      { date: '2026-06-02', value: null },
      { date: '2026-06-03', value: 50 }
    ])
    expect(aggregateDailyTrend(table, 'date', 'orders', 'count')).toEqual([
      { date: '2026-06-01', value: 2 },
      { date: '2026-06-02', value: null },
      { date: '2026-06-03', value: 1 }
    ])
  })

  it('使用尾随七日窗口，留空与补零会得到不同均值和参与天数', () => {
    const table = parseCsv([
      'date,value',
      '2026-06-01,10',
      '2026-06-02,10',
      '2026-06-03,50',
      '2026-06-05,10',
      '2026-06-06,100',
      '2026-06-07,10',
      '2026-06-08,10'
    ].join('\n'))
    const daily = aggregateDailyTrend(table, 'date', 'value', 'sum')
    const leave = addMovingAverage(daily, 7, 'leave')
    const zero = addMovingAverage(daily, 7, 'zero')

    expect(leave[0]).toMatchObject({ date: '2026-06-01', value: 10, movingAverage: 10, daysIncluded: 1 })
    expect(leave[3]).toMatchObject({ date: '2026-06-04', value: null, movingAverage: 70 / 3, daysIncluded: 3 })
    expect(zero[3]).toMatchObject({ date: '2026-06-04', value: null, movingAverage: 17.5, daysIncluded: 4 })
    expect(leave[7]).toMatchObject({ movingAverage: 190 / 6, daysIncluded: 6 })
    expect(zero[7]).toMatchObject({ movingAverage: 190 / 7, daysIncluded: 7 })
  })

  it('按日历天计算三十日窗口并报告当前有效样本数', () => {
    const table = parseCsv([
      'date,value',
      '2026-01-01,30',
      '2026-01-30,60',
      '2026-01-31,90'
    ].join('\n'))
    const daily = aggregateDailyTrend(table, 'date', 'value', 'sum')
    const smoothed = addMovingAverage(daily, 30, 'leave')

    expect(smoothed[0]).toMatchObject({ movingAverage: 30, daysIncluded: 1 })
    expect(smoothed[29]).toMatchObject({ date: '2026-01-30', movingAverage: 45, daysIncluded: 2 })
    expect(smoothed[30]).toMatchObject({ date: '2026-01-31', movingAverage: 75, daysIncluded: 2 })
  })
})
