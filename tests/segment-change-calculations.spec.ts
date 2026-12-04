import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/features/csv-scorecards/data'
import { compareSegmentChanges, discoverPeriods } from '../src/features/segment-change/calculations'

describe('segment change calculations', () => {
  it('attributes negative movements and segments found in only one period', () => {
    const table = parseCsv([
      'date,region,revenue',
      '2026-04-02,North,10',
      '2026-04-03,South,-5',
      '2026-04-04,East,7',
      '2026-05-02,North,7',
      '2026-05-03,South,-9',
      '2026-05-04,West,4'
    ].join('\n'))

    expect(discoverPeriods(table, 'date')).toEqual(['2026-04', '2026-05'])
    const analysis = compareSegmentChanges(table, 'date', 'revenue', 'region', '2026-05', '2026-04')

    expect(analysis).toMatchObject({ currentTotal: 2, previousTotal: 12, totalChange: -10 })
    expect(analysis.segments.map(({ value, change }) => [value, change])).toEqual([
      ['East', -7], ['South', -4], ['West', 4], ['North', -3]
    ])
    expect(analysis.segments.reduce((total, segment) => total + segment.contribution, 0)).toBe(analysis.totalChange)
    expect(analysis.segments.find(({ value }) => value === 'East')).toMatchObject({
      currentValue: 0, previousValue: 7, currentRows: [], previousRows: [{ region: 'East' }]
    })
    expect(analysis.segments.find(({ value }) => value === 'West')).toMatchObject({
      currentValue: 4, previousValue: 0, previousRows: []
    })
  })

  it('handles a zero previous total and marks a zero overall change share as undefined', () => {
    const table = parseCsv([
      'date,region,revenue',
      '2026-04-02,North,10',
      '2026-04-03,South,-10',
      '2026-05-02,North,15',
      '2026-05-03,South,-10',
      '2026-06-02,North,10',
      '2026-06-03,South,-10'
    ].join('\n'))

    const fromZero = compareSegmentChanges(table, 'date', 'revenue', 'region', '2026-05', '2026-04')
    expect(fromZero).toMatchObject({ currentTotal: 5, previousTotal: 0, totalChange: 5 })
    expect(fromZero.segments.find(({ value }) => value === 'North')?.contributionPercent).toBe(100)
    expect(fromZero.segments.every(({ contributionPercent }) => Number.isFinite(contributionPercent))).toBe(true)

    const unchanged = compareSegmentChanges(table, 'date', 'revenue', 'region', '2026-06', '2026-04')
    expect(unchanged.totalChange).toBe(0)
    expect(unchanged.segments.every(({ contributionPercent }) => contributionPercent === null)).toBe(true)
  })
})
