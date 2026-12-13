import { describe, expect, it } from 'vitest'
import { dateValue, parseCsv } from '../src/features/csv-scorecards/data'
import { compareMetricValues, comparePeriods } from '../src/features/period-comparison/calculations'

const table = parseCsv([
  'date,region,revenue',
  '2026-01-01,North,100',
  '2026-01-01,South,50',
  '2026-01-01,,50',
  '2026-01-02,North,',
  '2026-02-01,North,200',
  '2026-02-01,South,0',
  '2026-02-01,West,30',
  '2026-02-02,West,not-a-number',
  '2026-03-01,North,300',
  'invalid-date,Other,900'
].join('\n'))
const currentRange: [number, number] = [dateValue('2026-02-01')!, dateValue('2026-02-02')!]
const previousRange: [number, number] = [dateValue('2026-01-01')!, dateValue('2026-01-02')!]

describe('period comparison calculations', () => {
  it('compares pre-aggregated values and reports empty or non-comparable states', () => {
    expect(compareMetricValues(120, 100)).toEqual({
      currentValue: 120,
      previousValue: 100,
      change: 20,
      changePercent: 20,
      changeStatus: 'comparable',
      changePercentStatus: 'comparable'
    })
    expect(compareMetricValues(12, 0)).toMatchObject({
      change: 12,
      changePercent: null,
      changeStatus: 'comparable',
      changePercentStatus: 'not-comparable'
    })
    expect(compareMetricValues(12, null).changeStatus).toBe('not-comparable')
    expect(compareMetricValues(null, null).changePercentStatus).toBe('no-data')
  })

  it('compares selected aggregation and ranks changed groups, including blanks and one-sided groups', () => {
    const result = comparePeriods(table.rows, 'date', 'revenue', 'sum', currentRange, previousRange, 'region')

    expect(result).toMatchObject({
      currentTotal: 230,
      previousTotal: 200,
      change: 30,
      changePercent: 15,
      changeStatus: 'comparable',
      changePercentStatus: 'comparable'
    })
    expect(result.groups[0]).toMatchObject({ value: 'North', currentValue: 200, previousValue: 100, change: 100, changePercent: 100 })
    expect(result.groups.find(({ value }) => value === '（空白）')).toMatchObject({
      currentValue: 0,
      previousValue: 50,
      change: -50,
      changePercent: -100,
      changeStatus: 'comparable',
      changePercentStatus: 'comparable'
    })
    expect(result.groups.find(({ value }) => value === 'South')).toMatchObject({
      currentValue: 0,
      previousValue: 50,
      change: -50,
      changePercent: -100
    })
    expect(result.groups.find(({ value }) => value === 'West')).toMatchObject({
      currentValue: 30,
      previousValue: 0,
      change: 30,
      changePercent: null,
      changePercentStatus: 'not-comparable'
    })
  })

  it('reuses count and average semantics and leaves zero-baseline percentages undefined', () => {
    const count = comparePeriods(table.rows, 'date', 'revenue', 'count', currentRange, previousRange)
    expect(count).toMatchObject({ currentTotal: 3, previousTotal: 3, change: 0, changePercent: 0 })

    const average = comparePeriods(table.rows, 'date', 'revenue', 'average', currentRange, previousRange, 'region')
    expect(average.currentTotal).toBeCloseTo(230 / 3)
    expect(average.previousTotal).toBeCloseTo(200 / 3)
    expect(average.changePercent).toBeCloseTo(15)
    expect(average.groups.find(({ value }) => value === 'West')).toMatchObject({ currentValue: 30, previousValue: 0, changePercent: null })

    const fromZero = comparePeriods(
      parseCsv('date,region,revenue\n2026-01-01,A,0\n2026-02-01,A,12').rows,
      'date', 'revenue', 'sum', [dateValue('2026-02-01')!, dateValue('2026-02-01')!],
      [dateValue('2026-01-01')!, dateValue('2026-01-01')!]
    )
    expect(fromZero).toMatchObject({
      currentTotal: 12,
      previousTotal: 0,
      change: 12,
      changePercent: null,
      changeStatus: 'comparable',
      changePercentStatus: 'not-comparable'
    })
  })

  it('distinguishes a range with no valid measurements from an observed zero total', () => {
    const result = comparePeriods(
      parseCsv('date,region,revenue\n2026-02-01,A,12').rows,
      'date', 'revenue', 'sum', [dateValue('2026-02-01')!, dateValue('2026-02-01')!],
      [dateValue('2026-01-01')!, dateValue('2026-01-01')!]
    )
    expect(result).toMatchObject({
      currentTotal: 12,
      previousTotal: null,
      change: null,
      changePercent: null,
      changeStatus: 'not-comparable',
      changePercentStatus: 'not-comparable'
    })
  })

  it('marks two empty periods as no-data', () => {
    const result = comparePeriods(
      parseCsv('date,region,revenue\n2026-03-01,A,12').rows,
      'date', 'revenue', 'sum', [dateValue('2026-02-01')!, dateValue('2026-02-01')!],
      [dateValue('2026-01-01')!, dateValue('2026-01-01')!]
    )

    expect(result).toMatchObject({
      currentTotal: null,
      previousTotal: null,
      change: null,
      changePercent: null,
      changeStatus: 'no-data',
      changePercentStatus: 'no-data'
    })
  })

  it('includes both range endpoints and excludes adjacent dates', () => {
    const result = comparePeriods(
      parseCsv([
        'date,revenue',
        '2026-04-01,-20',
        '2026-04-02,30',
        '2026-04-03,50',
        '2026-04-04,1000'
      ].join('\n')).rows,
      'date', 'revenue', 'sum', [dateValue('2026-04-02')!, dateValue('2026-04-03')!],
      [dateValue('2026-04-01')!, dateValue('2026-04-01')!]
    )

    expect(result).toMatchObject({ currentTotal: 80, previousTotal: -20, change: 100, changePercent: 500 })
  })
})
