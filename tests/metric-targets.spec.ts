import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/features/csv-scorecards/data'
import { calculateCsvTargetPeriodValues } from '../src/features/metric-targets/csv-period'

const table = parseCsv(readFileSync(resolve(process.cwd(), 'public/examples/metric-targets-sales-defects.csv'), 'utf8'))

describe('CSV 指标目标周期口径', () => {
  it('按自然周和自然月分别求和', () => {
    const result = calculateCsvTargetPeriodValues(table, '日期', '销售额', 'sum')

    expect(result).toEqual({
      asOfDate: '2026-12-08',
      values: { week: 310000, month: 1040000 }
    })
  })

  it('降低型指标沿用平均值并支持记录计数', () => {
    const average = calculateCsvTargetPeriodValues(table, '日期', '缺陷率', 'average')
    const count = calculateCsvTargetPeriodValues(table, '日期', '销售额', 'count')

    expect(average?.values).toEqual({ week: 2.1, month: 3.125 })
    expect(count?.values).toEqual({ week: 2, month: 8 })
  })
})
