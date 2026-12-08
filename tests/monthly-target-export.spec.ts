import { describe, expect, it } from 'vitest'
import { buildDashboardViewHtml } from '../src/features/dashboard-views/export'
import { buildScorecardSnapshot } from '../src/features/csv-scorecards/snapshot'
import { calculateMonthlyTargetProgress } from '../src/features/monthly-targets/monthlyTarget'

describe('月度目标 HTML 导出', () => {
  const progress = calculateMonthlyTargetProgress(
    { metricId: 'revenue', month: '2026-02', target: 1000 },
    [{ date: '2026-02-18', value: 1500 }],
    { asOfDate: '2026-02-18' }
  )
  const target = {
    metricId: 'revenue',
    column: '销售额',
    aggregation: 'sum' as const,
    progress,
    filterSummary: '地区：华东'
  }

  it('在独立 HTML 快照保留求和口径、筛选、截止日和未封顶超额结果', () => {
    const html = buildScorecardSnapshot('销售复盘', 'sales.csv', 'sum', [], [], [target])

    expect(html).toContain('统计口径：求和')
    expect(html).toContain('业务筛选：地区：华东')
    expect(html).toContain('数据截止日期：2026-02-18')
    expect(html).toContain('超额完成 500')
    expect(html).toContain('150.0%')
  })

  it('在已保存仪表盘 HTML 快照中包含同一份月度目标结果', () => {
    const share = {
      view: {
        id: 'sales',
        name: '销售复盘',
        filters: { dateColumn: '日期', selectedMeasures: ['销售额'], aggregation: 'sum' as const, period: 30 },
        cards: [],
        annotations: [],
        createdAt: '2026-02-18T00:00:00.000Z',
        updatedAt: '2026-02-18T00:00:00.000Z'
      },
      sourceName: 'sales.csv',
      metrics: []
    }

    const html = buildDashboardViewHtml(share, [target])

    expect(html).toContain('统计口径：求和')
    expect(html).toContain('业务筛选：地区：华东')
    expect(html).toContain('数据截止日期：2026-02-18')
    expect(html).toContain('超额完成 500')
    expect(html).toContain('150.0%')
  })
})
