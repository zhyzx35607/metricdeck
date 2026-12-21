import { describe, expect, it } from 'vitest'
import { buildPeriodComparisonCsv, buildPeriodComparisonHtml, type PeriodComparisonExportData } from '../src/features/period-comparison/export'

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
