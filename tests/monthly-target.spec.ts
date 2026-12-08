import { describe, expect, it } from 'vitest'
import { calculateMonthlyTargetProgress } from '../src/features/monthly-targets/monthlyTarget'

const observations = [
  { date: '2026-01-05', value: 1200, region: '华东' },
  { date: '2026-01-12', value: 800, region: '华东' },
  { date: '2026-01-20', value: 1000, region: '华南' },
  { date: '2026-02-03', value: 900, region: '华东' },
  { date: '2026-02-10', value: 600, region: '华东' },
  { date: '2026-02-18', value: 500, region: '华南' }
]

describe('月度目标进度计算', () => {
  it('按所选月份求和并应用截止日期', () => {
    const progress = calculateMonthlyTargetProgress(
      { metricId: 'sales', month: '2026-01', target: 4000 },
      observations,
      { asOfDate: '2026-01-31' }
    )

    expect(progress).toMatchObject({
      actual: 3000,
      completionPercent: 75,
      remaining: 1000,
      exceeded: 0,
      dataCutoffDate: '2026-01-20'
    })

    const partialMonth = calculateMonthlyTargetProgress(
      { metricId: 'sales', month: '2026-01', target: 2500 },
      observations,
      { asOfDate: '2026-01-12' }
    )
    expect(partialMonth).toMatchObject({ actual: 2000, completionPercent: 80, dataCutoffDate: '2026-01-12' })
  })

  it('显示华东筛选后的超额完成比例与差额', () => {
    const eastChina = observations.filter(item => item.region === '华东')
    const progress = calculateMonthlyTargetProgress(
      { metricId: 'sales-east', month: '2026-02', target: 1000 },
      eastChina,
      { asOfDate: '2026-02-28' }
    )

    expect(progress).toMatchObject({
      actual: 1500,
      completionPercent: 150,
      remaining: 0,
      exceeded: 500,
      dataCutoffDate: '2026-02-10'
    })
  })

  it('无当月数据时不伪造数据截止日期', () => {
    const progress = calculateMonthlyTargetProgress(
      { metricId: 'sales', month: '2026-03', target: 1000 },
      observations,
      { asOfDate: '2026-03-10' }
    )

    expect(progress).toMatchObject({ actual: null, completionPercent: null, dataCutoffDate: null })
  })

  it('以所选数据日期和月份边界内最后一条记录作为截止日期', () => {
    const progress = calculateMonthlyTargetProgress(
      { metricId: 'sales', month: '2026-02', target: 2000 },
      observations,
      { asOfDate: '2026-02-18' }
    )

    expect(progress).toMatchObject({ actual: 2000, dataCutoffDate: '2026-02-18' })
  })
})
