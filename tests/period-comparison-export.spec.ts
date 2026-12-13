import { describe, expect, it } from 'vitest'
import { buildPeriodComparisonHtml, type PeriodComparisonExportData } from '../src/features/period-comparison/export'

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

    expect(html).toContain('对照期总值为 0，变化百分比不适用。')
    expect(html).toContain('<p class="muted">不适用（对照值为 0）</p>')
    expect(html).toContain('<td class="positive">+10</td>')
    expect(html).toContain('<td>不适用（对照值为 0）</td>')
  })
})
