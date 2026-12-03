import { describe, expect, it } from 'vitest'
import { parseCsv, summarizeMetric, type CsvTable } from '../src/features/csv-scorecards/data'

describe('CSV scorecard calculations', () => {
  it('parses quoted CSV fields and sums selected measures', () => {
    const table = parseCsv('date,revenue,region\n2025-01-01,1200,"North, West"\n2025-01-02,800,South')
    const summary = summarizeMetric(table, 'date', 'revenue', 'sum', 30)

    expect(table.rows[0]?.region).toBe('North, West')
    expect(summary?.currentValue).toBe(2000)
  })

  it('compares the selected period with the immediately preceding equal-length period', () => {
    const table: CsvTable = parseCsv([
      'date,signups',
      '2025-01-01,1',
      '2025-01-02,2',
      '2025-01-05,4',
      '2025-01-09,5',
      '2025-01-10,10',
      '2025-01-11,20',
      '2025-01-12,40',
      '2025-01-20,50',
      '2025-01-31,60',
      '2025-02-01,30',
      '2025-02-04,40',
      '2025-02-10,60'
    ].join('\n'))
    const week = summarizeMetric(table, 'date', 'signups', 'sum', 7)
    const month = summarizeMetric(table, 'date', 'signups', 'average', 30)

    expect(week?.currentValue).toBe(100)
    expect(week?.previousValue).toBe(90)
    expect(week?.changePercent).toBeCloseTo(11.111, 2)
    expect(week?.previousLabel).toContain('Previous 7 days')
    expect(month?.currentValue).toBeCloseTo(46.667, 2)
    expect(month?.previousLabel).toContain('Previous 30 days')
  })

  it('uses one reporting window when a measure has no value on the latest date', () => {
    const table = parseCsv([
      'date,signups,revenue',
      '2025-01-01,10,100',
      '2025-01-02,20,200',
      '2025-01-03,30,',
      '2025-01-04,40,400'
    ].join('\n'))
    const signups = summarizeMetric(table, 'date', 'signups', 'sum', 2)
    const revenue = summarizeMetric(table, 'date', 'revenue', 'sum', 2)

    expect(signups?.currentLabel).toBe(revenue?.currentLabel)
    expect(signups?.previousLabel).toBe(revenue?.previousLabel)
    expect(revenue?.currentValue).toBe(400)
  })
})
