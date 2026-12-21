import { describe, expect, it } from 'vitest'
import {
  buildDashboardAnalysisSnapshotHtml,
  buildPeriodComparisonCsv,
  buildPeriodComparisonHtml,
  type DashboardAnalysisSnapshotData,
  type PeriodComparisonExportData
} from '../src/features/period-comparison/export'

const comparableReport: PeriodComparisonExportData = {
  title: '销售额',
  metricLabel: '销售额',
  aggregationLabel: '求和',
  dimension: '地区',
  currentRange: '2026-03-08 至 2026-03-14',
  previousRange: '2026-03-01 至 2026-03-07',
  currentTotal: 10,
  previousTotal: 5,
  change: 5,
  changePercent: 100,
  changeStatus: 'comparable',
  changePercentStatus: 'comparable',
  groups: [{
    value: '华东',
    currentValue: 10,
    previousValue: 5,
    change: 5,
    changePercent: 100,
    changeStatus: 'comparable',
    changePercentStatus: 'comparable'
  }]
}

describe('周期比较离线报告状态', () => {
  it('两期都无数据时显示无数据状态和提示', () => {
    const html = buildPeriodComparisonHtml({
      ...comparableReport,
      currentTotal: null,
      previousTotal: null,
      change: null,
      changePercent: null,
      changeStatus: 'no-data',
      changePercentStatus: 'no-data',
      groups: []
    })

    expect(html).toContain('<strong>无数据</strong>')
    expect(html).toContain('<p class="muted">无数据</p>')
    expect(html).toContain('本期和对照期均没有可计算的指标值，差额和变化百分比均无数据。')
  })

  it('仅本期缺少数据时将差额和百分比显示为不可比较', () => {
    const html = buildPeriodComparisonHtml({
      ...comparableReport,
      currentTotal: null,
      previousTotal: 5,
      change: null,
      changePercent: null,
      changeStatus: 'not-comparable',
      changePercentStatus: 'not-comparable',
      groups: []
    })

    expect(html).toContain('本期没有可计算的指标值，无法比较两期变化。')
    expect(html).toContain('<strong>不可比较</strong>')
    expect(html).toContain('<p class="muted">不可比较</p>')
  })

  it('对照值为零时总差额保留数值且百分比不适用', () => {
    const html = buildPeriodComparisonHtml({
      ...comparableReport,
      currentTotal: 5,
      previousTotal: 0,
      change: 5,
      changePercent: null,
      changeStatus: 'comparable',
      changePercentStatus: 'not-comparable',
      groups: [{
        ...comparableReport.groups[0],
        previousValue: 0,
        change: 10,
        changePercent: null,
        changePercentStatus: 'not-comparable'
      }]
    })

    expect(html).toContain('对照期值为 0，变化百分比不适用。')
    expect(html).toContain('<p class="muted">不适用（对照值为 0）</p>')
    expect(html).toContain('<td class="positive">+10</td>')
    expect(html).toContain('<td>不适用（对照值为 0）</td>')
  })

  it('报告展示两期数据覆盖和业务筛选口径', () => {
    const html = buildPeriodComparisonHtml({
      ...comparableReport,
      currentCoverage: { calendarDays: 7, recordedDays: 5, validDays: 4, missingValues: 2 },
      previousCoverage: { calendarDays: 7, recordedDays: 7, validDays: 7, missingValues: 0 },
      businessFilter: '渠道：直营'
    })

    expect(html).toContain('数据覆盖情况')
    expect(html).toContain('日历 7 天 · 有记录 5 天 · 有效值 4 天 · 缺失指标值 2 条')
    expect(html).toContain('日历 7 天 · 有记录 7 天 · 有效值 7 天 · 缺失指标值 0 条')
    expect(html).toContain('业务筛选：渠道：直营')
    expect(html).toContain('统计仅使用已有且指标值有效的记录；未记录日期或缺失指标值不补零、不折算。即使没有业务筛选，日期范围内也可能没有记录。')
  })

  it('对业务筛选口径进行 HTML 转义', () => {
    const html = buildPeriodComparisonHtml({
      ...comparableReport,
      businessFilter: '<img src=x onerror="alert(1)">'
    })

    expect(html).toContain('业务筛选：&lt;img src=x onerror=&quot;alert(1)&quot;&gt;')
    expect(html).not.toContain('<img src=x')
  })

  it('兼容不含覆盖数据和业务筛选口径的旧版导出数据', () => {
    const html = buildPeriodComparisonHtml(comparableReport)

    expect(html).toContain('销售额 · 周期比较报告')
    expect(html).not.toContain('aria-label="数据覆盖情况"')
    expect(html).not.toContain('业务筛选：')
    expect(html).toContain('即使没有业务筛选，日期范围内也可能没有记录。')
  })
})

describe('周期比较 CSV 导出', () => {
  it('导出可见指标的周期、变化值，并转义逗号、引号和公式字符串', () => {
    const csv = buildPeriodComparisonCsv([{
      metricLabel: '=销售额, "直营"',
      currentRange: '2026-03-08 至 2026-03-14（7 天）',
      previousRange: '2026-03-01 至 2026-03-07（7 天）',
      currentTotal: 10,
      previousTotal: 5,
      change: 5,
      changePercent: 100,
      changeStatus: 'comparable',
      changePercentStatus: 'comparable'
    }, {
      metricLabel: '订单',
      currentRange: '2026-03-08 至 2026-03-14（7 天）',
      previousRange: '2026-03-01 至 2026-03-07（7 天）',
      currentTotal: 5,
      previousTotal: 0,
      change: 5,
      changePercent: null,
      changeStatus: 'comparable',
      changePercentStatus: 'not-comparable'
    }])

    expect(csv).toContain('\uFEFF指标,本期范围,对照期范围,本期值,对照期值,绝对变化,变化百分比')
    expect(csv).toContain('"\'=销售额, ""直营"""')
    expect(csv).toContain('2026-03-08 至 2026-03-14（7 天）')
    expect(csv).toContain('10,5,5,100')
    expect(csv).toContain('5,0,5,不适用（对照值为 0）')
  })

  it('为缺失和不可比较数据导出对应状态', () => {
    const csv = buildPeriodComparisonCsv([{
      metricLabel: '成本',
      currentRange: '本期范围',
      previousRange: '对照范围',
      currentTotal: null,
      previousTotal: 4,
      change: null,
      changePercent: null,
      changeStatus: 'not-comparable',
      changePercentStatus: 'not-comparable'
    }, {
      metricLabel: '收入',
      currentRange: '本期范围',
      previousRange: '对照范围',
      currentTotal: null,
      previousTotal: 0,
      change: null,
      changePercent: null,
      changeStatus: 'not-comparable',
      changePercentStatus: 'not-comparable'
    }])

    expect(csv).toContain('成本,本期范围,对照范围,无数据,4,不可比较,不可比较')
    expect(csv).toContain('收入,本期范围,对照范围,无数据,0,不可比较,不可比较')
  })
})

describe('看板离线分析快照', () => {
  const snapshot: DashboardAnalysisSnapshotData = {
    dashboardTitle: '销售分析看板',
    generatedAt: '2026-12-21 10:20:30',
    filters: [{ label: '地区', value: '华东' }, { label: '指标', value: '销售额、退款额' }],
    currentRange: '2026-11-01 至 2026-11-30',
    previousRange: '2026-10-15 至 2026-10-31',
    metrics: [{
      label: '销售额',
      description: '求和 · 万元',
      currentValue: '1,234.500 万元',
      previousValue: '0.000 万元',
      difference: '+1,234.500 万元',
      percentChange: '—',
      notes: ['上期数值为 0，无法计算变化比例。', '本期已记录 1 / 30 天，有效值 1 条，缺失值 0 条。']
    }, {
      label: '退款额',
      description: '均值 · 元',
      currentValue: '暂无数据',
      previousValue: '25.50 元',
      difference: '—',
      percentChange: '—',
      notes: ['本期暂无数据，无法比较。']
    }, {
      label: '变化率',
      description: '最新观测值 · %',
      currentValue: '0.000 %',
      previousValue: '0.250 %',
      difference: '−0.250 %',
      percentChange: '−100%',
      notes: []
    }]
  }

  it('原样保留显示文本、单位、小数、零值和缺失状态，不嵌入额外原始数据', () => {
    const data = {
      ...snapshot,
      rawCsv: 'private-source-row,987654321',
      metrics: snapshot.metrics.map(metric => ({
        ...metric,
        observations: [{ date: '1999-01-01', value: 987654321 }]
      }))
    }
    const html = buildDashboardAnalysisSnapshotHtml(data)
    const document = new DOMParser().parseFromString(html, 'text/html')

    expect(document.querySelector('[data-testid="snapshot-dashboard-title"]')?.textContent).toBe(snapshot.dashboardTitle)
    expect(document.querySelector('[data-testid="snapshot-generated-at"]')?.textContent).toBe(snapshot.generatedAt)
    expect(document.querySelector('[data-testid="snapshot-current-range"]')?.textContent).toBe(snapshot.currentRange)
    expect(document.querySelector('[data-testid="snapshot-previous-range"]')?.textContent).toBe(snapshot.previousRange)
    const filters = Array.from(document.querySelectorAll('[data-testid="snapshot-filter"]'))
    expect(filters.map(filter => ({
      label: filter.querySelector('dt')?.textContent,
      value: filter.querySelector('dd')?.textContent
    }))).toEqual(snapshot.filters)
    const metrics = Array.from(document.querySelectorAll('[data-testid="snapshot-metric"]'))
    expect(metrics).toHaveLength(snapshot.metrics.length)
    for (const [index, expected] of snapshot.metrics.entries()) {
      const metric = metrics[index]!
      expect(metric.tagName).toBe('ARTICLE')
      expect(metric.querySelector('h2')?.textContent).toBe(expected.label)
      expect(Array.from(metric.querySelectorAll('p'), paragraph => paragraph.textContent)).toEqual([expected.description, ...expected.notes])
      for (const [testId, value] of [
        ['current-value', expected.currentValue],
        ['previous-value', expected.previousValue],
        ['difference', expected.difference],
        ['percent-change', expected.percentChange]
      ]) {
        expect(metric.querySelector(`dd[data-testid="${testId}"]`)?.textContent).toBe(value)
      }
    }
    expect(html).not.toMatch(/private-source-row|987654321|1999-01-01|observations|rawCsv/)
    expect(document.querySelector('[hidden], input, template')).toBeNull()
    expect(document.body.textContent).toContain('静态快照')
    expect(document.body.textContent).toContain('不会自动更新')
  })

  it('所有动态字段均转义为文本，完整文件只使用内嵌样式且没有脚本或外部资源', () => {
    const payload = `<img src="https://example.invalid/pixel" onerror="alert('x')"><script>alert(1)</script>&`
    const html = buildDashboardAnalysisSnapshotHtml({
      dashboardTitle: `标题${payload}`,
      generatedAt: `时间${payload}`,
      filters: [{ label: `筛选${payload}`, value: `取值${payload}` }],
      currentRange: `本期${payload}`,
      previousRange: `上期${payload}`,
      metrics: [{
        label: `指标${payload}`,
        description: `口径${payload}`,
        currentValue: `当前值${payload}`,
        previousValue: `上期值${payload}`,
        difference: `差额${payload}`,
        percentChange: `比例${payload}`,
        notes: [`备注${payload}`]
      }]
    })
    const document = new DOMParser().parseFromString(html, 'text/html')
    const expectedFields = [
      ['snapshot-dashboard-title', '标题'],
      ['snapshot-generated-at', '时间'],
      ['snapshot-current-range', '本期'],
      ['snapshot-previous-range', '上期'],
      ['current-value', '当前值'],
      ['previous-value', '上期值'],
      ['difference', '差额'],
      ['percent-change', '比例']
    ]

    for (const [testId, prefix] of expectedFields) {
      expect(document.querySelector(`[data-testid="${testId}"]`)?.textContent).toBe(`${prefix}${payload}`)
    }
    expect(document.querySelector('[data-testid="snapshot-filter"] dt')?.textContent).toBe(`筛选${payload}`)
    expect(document.querySelector('[data-testid="snapshot-filter"] dd')?.textContent).toBe(`取值${payload}`)
    expect(document.querySelector('[data-testid="snapshot-metric"] h2')?.textContent).toBe(`指标${payload}`)
    expect(Array.from(document.querySelectorAll('[data-testid="snapshot-metric"] p'), paragraph => paragraph.textContent))
      .toEqual([`口径${payload}`, `备注${payload}`])
    expect(document.title).toContain(`标题${payload}`)
    expect(html).toMatch(/^<!doctype html>/i)
    expect(document.querySelector('meta[charset]')?.getAttribute('charset')).toBe('utf-8')
    expect(document.querySelector('style')?.textContent).toContain('@media print')
    expect(document.querySelector('script, link, iframe, object, embed, img, [src], [srcset], [href], [onerror], [onload]')).toBeNull()
    expect(document.querySelector('style')?.textContent).not.toMatch(/@import|url\s*\(/i)
    expect(html).toContain('&lt;img')
    expect(html).toContain('&quot;')
    expect(html).toContain('&#39;')
    expect(html).toContain('&amp;')
  })

  it('没有筛选和指标时仍提供可离线阅读的空状态', () => {
    const html = buildDashboardAnalysisSnapshotHtml({ ...snapshot, filters: [], metrics: [] })
    const document = new DOMParser().parseFromString(html, 'text/html')

    expect(document.querySelector('[data-testid="snapshot-dashboard-title"]')?.textContent).toBe(snapshot.dashboardTitle)
    expect(document.querySelectorAll('[data-testid="snapshot-filter"]')).toHaveLength(0)
    expect(document.querySelectorAll('[data-testid="snapshot-metric"]')).toHaveLength(0)
    expect(document.body.textContent).toContain('未设置筛选条件')
    expect(document.body.textContent).toContain('当前看板没有可展示的指标')
    expect(html).not.toMatch(/NaN|undefined|Infinity/)
  })
})
