import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCsv, summarizeMetric } from '../src/features/csv-scorecards/data'
import { calculateCsvTargetPeriodValues } from '../src/features/metric-targets/csv-period'
import { calculateMetricTargetProgress } from '../src/features/metric-targets/targets'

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

describe('CSV 指标参考目标', () => {
  it('用真实销售额和缺陷率的最新有效值判断双向目标', () => {
    const sales = summarizeMetric(table, '日期', '销售额', 'sum', 7)
    const defects = summarizeMetric(table, '日期', '缺陷率', 'average', 7)
    const salesProgress = calculateMetricTargetProgress(
      { value: 150000, direction: 'higher', name: '日销售目标' },
      [...(sales?.trend.map(point => point.value) ?? []), null, Number.NaN, undefined]
    )
    const defectProgress = calculateMetricTargetProgress(
      { value: 2.2, direction: 'lower', name: '缺陷率上限' },
      defects?.trend.map(point => point.value) ?? []
    )

    expect(salesProgress).toEqual({ current: 160000, target: 150000, gap: 10000, status: 'met' })
    expect(defectProgress.current).toBe(2)
    expect(defectProgress.gap).toBeCloseTo(-0.2)
    expect(defectProgress.status).toBe('met')
  })

  it('保留零目标和负值差额，缺失数据不产生达标状态', () => {
    const target = { value: 0, direction: 'higher' as const, name: '盈亏平衡' }

    expect(calculateMetricTargetProgress(target, [null, 0, undefined])).toEqual({
      current: 0, target: 0, gap: 0, status: 'at'
    })
    expect(calculateMetricTargetProgress(target, [-5])).toEqual({
      current: -5, target: 0, gap: -5, status: 'missed'
    })
    expect(calculateMetricTargetProgress({ ...target, direction: 'lower' }, [-5]).status).toBe('met')
    expect(calculateMetricTargetProgress(target, [null, undefined, Number.NaN, Infinity])).toEqual({
      current: null, target: 0, gap: null, status: null
    })
  })
})
