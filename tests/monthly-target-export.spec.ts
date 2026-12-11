import { describe, expect, it } from 'vitest'
import { buildDashboardViewHtml } from '../src/features/dashboard-views/export'
import { buildScorecardSnapshot } from '../src/features/csv-scorecards/snapshot'
import { parseCsv, summarizeMetric } from '../src/features/csv-scorecards/data'
import { calculateMonthlyTargetProgress } from '../src/features/monthly-targets/monthlyTarget'
import { addMovingAverage, aggregateDailyTrend } from '../src/features/trend-smoothing/calculations'

describe('月度目标 HTML 导出', () => {
  const table = parseCsv('日期,销售额\n2026-02-10,900\n2026-02-18,600')
  const summary = summarizeMetric(table, '日期', '销售额', 'sum', 30)!
  const chartTrend = addMovingAverage(aggregateDailyTrend(table, '日期', '销售额', 'sum'), 7, 'leave')
    .map(point => ({ ...point, label: point.date }))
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
    const html = buildScorecardSnapshot('销售复盘', 'sales.csv', 'sum', [
      { column: '销售额', summary, chartTrend }
    ], [], [target], undefined, { window: 7, missingDatePolicy: 'leave' })

    expect(html).toContain('统计口径：求和')
    expect(html).toContain('业务筛选：地区：华东')
    expect(html).toContain('数据截止日期：2026-02-18')
    expect(html).toContain('超额完成 500')
    expect(html).toContain('150.0%')
    expect(html).toContain('每日求和后计算最近 7 个日历日的均值')
    expect(html).toContain('缺失日期不参与分子和分母')
    expect(html).toContain('<path class="moving-average-series"')
    expect(html).not.toMatch(/NaN|undefined/)
  })

  it('未启用平滑时仍导出原始趋势和月度目标', () => {
    const html = buildScorecardSnapshot('销售复盘', 'sales.csv', 'sum', [
      { column: '销售额', summary }
    ], [], [target])

    expect(html).toContain('未启用移动平均')
    expect(html).toContain('<path class="line" d="M')
    expect(html).not.toContain('<path class="moving-average-series"')
    expect(html).toContain('超额完成 500')
    expect(html).not.toMatch(/NaN|undefined/)
  })

  it.each(['line', 'bar'] as const)('指标卡 %s 导出按最新原值计算差额并转义标线名称', chartType => {
    const html = buildScorecardSnapshot('销售复盘', 'sales.csv', 'sum', [
      { id: 'revenue', column: '销售额', summary, chartTrend }
    ], [], [], undefined, { window: 7, missingDatePolicy: 'leave' }, {
      metricTargets: { revenue: { value: 1000, direction: 'higher', name: '<img src=x onerror=alert(1)>' } },
      chartTypes: { revenue: chartType }
    })

    expect(html).toContain('最新有效值 600 · 目标 ≥ 1,000 · 还差 400')
    expect(html).toContain('metric-target-missed')
    expect(html).toContain('<line class="metric-target-line"')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain(chartType === 'bar' ? '<rect class="metric-bar"' : '<path class="line" d="M')
    expect(html).toContain('<path class="moving-average-series"')
    expect(html).not.toMatch(/NaN|undefined|Infinity/)
  })

  it('零目标按差额判断，空趋势和全缺失趋势保留目标线且不误报达标', () => {
    const zeroTable = parseCsv('日期,销售额\n2026-02-17,-10\n2026-02-18,0')
    const zeroSummary = summarizeMetric(zeroTable, '日期', '销售额', 'sum', 30)!
    const options = { metricTargets: { revenue: { value: 0, direction: 'lower' as const, name: '成本上限' } } }
    const zeroHtml = buildScorecardSnapshot('零目标', 'zero.csv', 'sum', [
      { id: 'revenue', column: '销售额', summary: zeroSummary }
    ], [], [], undefined, undefined, options)

    expect(zeroHtml).toContain('metric-target-at')
    expect(zeroHtml).toContain('最新有效值 0 · 目标 ≤ 0 · 与目标持平 · 零目标按差额判断')
    for (const emptyTrend of [[], chartTrend.map(point => ({ ...point, value: null, movingAverage: null }))]) {
      const html = buildScorecardSnapshot('暂无数据', 'empty.csv', 'sum', [
        { id: 'revenue', column: '销售额', summary: zeroSummary, chartTrend: emptyTrend, currentValueMissing: true }
      ], [], [], undefined, undefined, options)
      expect(html).toContain('metric-target-unavailable')
      expect(html).toContain('<strong>暂无数据</strong>')
      expect(html).toContain('暂无有效数据 · 目标 ≤ 0 · 暂无有效数据 · 零目标按差额判断')
      expect(html).toContain('<line class="metric-target-line"')
      expect(html).not.toContain('<strong>刚好达标</strong>')
      expect(html).not.toMatch(/NaN|undefined|Infinity/)
    }
  })

  it('在已保存仪表盘 HTML 快照中包含同一份月度目标结果', () => {
    const share = {
      view: {
        id: 'sales',
        name: '销售复盘',
        filters: { dateColumn: '日期', selectedMeasures: ['销售额'], aggregation: 'sum' as const, period: 30 as const },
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
