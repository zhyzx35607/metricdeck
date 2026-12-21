import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import DashboardPeriodComparison from '../src/features/period-comparison/DashboardPeriodComparison.vue'
import type { KpiMetric } from '../src/types/dashboard'

const november = { startDate: '2026-11-01', endDate: '2026-11-30' }

function makeMetric(id: string, observations: KpiMetric['observations']): KpiMetric {
  return { id, label: id, value: 999, unit: '', aggregation: 'sum', deltaPercent: 0, sparkline: [], observations }
}

const revenue = makeMetric('revenue', [
  { date: '2026-10-01', value: 10 },
  { date: '2026-10-31', value: 20 },
  { date: '2026-11-01', value: 15 },
  { date: '2026-11-30', value: 45 },
  { date: '2026-12-01', value: 25 },
  { date: '2026-12-14', value: 65 }
])

function mountComparison(metrics: KpiMetric[], currentRange = november) {
  return mount(DashboardPeriodComparison, {
    props: { dashboardId: 'revenue-example', metrics, currentRange }
  })
}

function expectPreviousRange(panel: ReturnType<typeof mountComparison>, startDate: string, endDate: string) {
  expect(panel.get<HTMLInputElement>('[data-testid="dashboard-period-previous-start"]').element.value).toBe(startDate)
  expect(panel.get<HTMLInputElement>('[data-testid="dashboard-period-previous-end"]').element.value).toBe(endDate)
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('看板周期对比', () => {
  it('完整自然月默认对比前一自然月', () => {
    const panel = mountComparison([revenue])

    expectPreviousRange(panel, '2026-10-01', '2026-10-31')
    const row = panel.get('[data-testid="dashboard-period-comparison-metric-revenue"]')
    expect(row.get('[data-testid="current-value"]').text()).toBe('60')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('30')
    expect(row.get('[data-testid="difference"]').text()).toBe('+30')
    expect(row.get('[data-testid="percent-change"]').text()).toBe('+100%')
  })

  it.each([
    [{ startDate: '2024-03-01', endDate: '2024-03-31' }, '2024-02-01', '2024-02-29'],
    [{ startDate: '2027-01-01', endDate: '2027-01-31' }, '2026-12-01', '2026-12-31'],
    [{ startDate: '2026-11-01', endDate: '2026-11-29' }, '2026-10-03', '2026-10-31']
  ])('正确推导闰月、跨年及非完整月的上期：%j', (currentRange, previousStart, previousEnd) => {
    const panel = mountComparison([revenue], currentRange)

    expectPreviousRange(panel, previousStart, previousEnd)
  })

  it('自定义本期使用等长上期，本期变更后清除手动上期', async () => {
    const panel = mountComparison([revenue], { startDate: '2026-12-01', endDate: '2026-12-14' })
    const row = panel.get('[data-testid="dashboard-period-comparison-metric-revenue"]')

    expectPreviousRange(panel, '2026-11-17', '2026-11-30')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('45')

    await panel.get('[data-testid="dashboard-period-previous-start"]').setValue('2026-10-01')
    await panel.get('[data-testid="dashboard-period-previous-end"]').setValue('2026-10-31')
    expectPreviousRange(panel, '2026-10-01', '2026-10-31')
    expect(row.get('[data-testid="current-value"]').text()).toBe('90')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('30')
    expect(panel.emitted('update:currentRange')).toBeUndefined()

    const currentRange = { startDate: '2026-12-01', endDate: '2026-12-13' }
    await panel.get('[data-testid="dashboard-period-current-end"]').setValue(currentRange.endDate)
    expect(panel.emitted('update:currentRange')).toEqual([[currentRange]])
    await panel.setProps({ currentRange })

    expectPreviousRange(panel, '2026-11-18', '2026-11-30')
    expect(row.get('[data-testid="current-value"]').text()).toBe('25')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('45')
  })

  it('按看板隔离手动上期，恢复自动上期不修改本期', async () => {
    const panel = mountComparison([revenue])
    const reset = panel.get<HTMLButtonElement>('[data-testid="dashboard-period-previous-reset"]')

    expect(reset.element.disabled).toBe(true)
    await panel.get('[data-testid="dashboard-period-previous-start"]').setValue('2026-09-01')
    await panel.get('[data-testid="dashboard-period-previous-end"]').setValue('2026-09-30')
    expect(reset.element.disabled).toBe(false)

    await panel.setProps({ dashboardId: 'another-dashboard', currentRange: { startDate: '2026-12-01', endDate: '2026-12-14' } })
    expectPreviousRange(panel, '2026-11-17', '2026-11-30')
    expect(reset.element.disabled).toBe(true)
    await panel.get('[data-testid="dashboard-period-previous-start"]').setValue('2026-10-01')
    await panel.get('[data-testid="dashboard-period-previous-end"]').setValue('2026-10-31')
    await reset.trigger('click')
    expectPreviousRange(panel, '2026-11-17', '2026-11-30')
    expect(reset.element.disabled).toBe(true)
    expect(panel.emitted('update:currentRange')).toBeUndefined()

    await panel.setProps({ dashboardId: 'revenue-example', currentRange: november })
    expectPreviousRange(panel, '2026-09-01', '2026-09-30')
    expect(reset.element.disabled).toBe(false)
  })

  it('筛选后的指标与观测变化同步更新，不清除手动上期', async () => {
    const removed = makeMetric('removed', [{ date: '2026-11-30', value: 100 }])
    const panel = mountComparison([revenue, removed])
    await panel.get('[data-testid="dashboard-period-previous-start"]').setValue('2026-10-15')

    await panel.setProps({
      metrics: [makeMetric('revenue', [
        { date: '2026-10-31', value: 12 },
        { date: '2026-11-30', value: 18 }
      ])]
    })

    expect(panel.find('[data-testid="dashboard-period-comparison-metric-removed"]').exists()).toBe(false)
    expectPreviousRange(panel, '2026-10-15', '2026-10-31')
    const row = panel.get('[data-testid="dashboard-period-comparison-metric-revenue"]')
    expect(row.get('[data-testid="current-value"]').text()).toBe('18')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('12')
    expect(row.get('[data-testid="difference"]').text()).toBe('+6')
    expect(row.get('[data-testid="percent-change"]').text()).toBe('+50%')
  })

  it('无日期观测时明确说明原因，不使用指标卡汇总值替代', () => {
    const panel = mountComparison([
      makeMetric('undated', undefined),
      makeMetric('empty', []),
      makeMetric('invalid', [{ date: '2026-02-30', value: 80 }]),
      makeMetric('dated-missing', [{ date: '2026-11-30', value: null }])
    ])

    for (const metricId of ['undated', 'empty', 'invalid']) {
      const row = panel.get(`[data-testid="dashboard-period-comparison-metric-${metricId}"]`)
      expect(row.get('[data-testid="current-value"]').text()).toBe('暂无数据')
      expect(row.get('[data-testid="previous-value"]').text()).toBe('暂无数据')
      expect(row.get('[data-testid="difference"]').text()).toBe('—')
      expect(row.get('[data-testid="percent-change"]').text()).toBe('—')
      expect(row.get('[data-testid="comparison-status"]').text()).toContain('暂无有效日期观测')
    }

    const datedMissing = panel.get('[data-testid="dashboard-period-comparison-metric-dated-missing"]')
    expect(datedMissing.get('[data-testid="comparison-status"]').text()).toContain('本期和上期均暂无数据')
    expect(datedMissing.get('[data-testid="comparison-status"]').text()).not.toContain('日期观测')
    expect(datedMissing.text()).toContain('有效值 0 条')
    expect(datedMissing.text()).toContain('缺失值 1 条')
  })

  it('导出当前比较结果和手动对照期，空指标时禁用导出', async () => {
    const panel = mountComparison([revenue])
    const createObjectUrl = vi.fn(() => 'blob:period-comparison')
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    vi.stubGlobal('URL', { createObjectURL: createObjectUrl, revokeObjectURL: vi.fn() })

    await panel.get('[data-testid="dashboard-period-previous-start"]').setValue('2026-10-01')
    await panel.get('[data-testid="dashboard-period-previous-end"]').setValue('2026-10-01')
    const row = panel.get('[data-testid="dashboard-period-comparison-metric-revenue"]')
    expect(row.get('[data-testid="current-value"]').text()).toBe('60')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('10')
    expect(row.get('[data-testid="difference"]').text()).toBe('+50')
    expect(row.get('[data-testid="percent-change"]').text()).toBe('+500%')

    await panel.get('[data-testid="dashboard-period-comparison-export-csv"]').trigger('click')

    expect(createObjectUrl).toHaveBeenCalledOnce()
    const csv = await readBlob(createObjectUrl.mock.calls[0][0] as Blob)
    expect(csv).toContain('revenue,2026-11-01 至 2026-11-30,2026-10-01 至 2026-10-01,60,10,50,500')
    expect(anchorClick).toHaveBeenCalledOnce()

    const emptyPanel = mountComparison([])
    expect((emptyPanel.get<HTMLButtonElement>('[data-testid="dashboard-period-comparison-export-csv"]').element).disabled).toBe(true)
  })

  it('离线分析快照沿用筛选后的可见格式和手动对照期', async () => {
    const panel = mount(DashboardPeriodComparison, {
      props: {
        dashboardId: 'revenue-example',
        dashboardTitle: '净收入分析',
        filters: [{ label: '地区', value: '华东' }],
        snapshotVisible: false,
        metrics: [
          makeMetric('removed', [{ date: '2026-11-30', value: 500 }]),
          {
            ...makeMetric('net-revenue', [
              { date: '2026-10-01', value: 5.125 },
              { date: '2026-10-31', value: 12.375 },
              { date: '2026-11-30', value: 30.25 }
            ]),
            label: '净收入',
            unit: '万元',
            decimals: 2
          }
        ],
        currentRange: november
      }
    })
    const createObjectUrl = vi.fn(() => 'blob:analysis-snapshot')
    let downloadName = ''
    const anchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      downloadName = this.download
    })
    vi.stubGlobal('URL', { createObjectURL: createObjectUrl, revokeObjectURL: vi.fn() })

    await panel.get('[data-testid="dashboard-period-previous-start"]').setValue('2026-10-01')
    await panel.get('[data-testid="dashboard-period-previous-end"]').setValue('2026-10-01')
    await panel.setProps({
      metrics: [{
        ...makeMetric('net-revenue', [
          { date: '2026-10-01', value: 5.125 },
          { date: '2026-10-31', value: 12.375 },
          { date: '2026-11-30', value: 30.25 }
        ]),
        label: '净收入',
        unit: '万元',
        decimals: 2
      }]
    })

    const row = panel.get('[data-testid="dashboard-period-comparison-metric-net-revenue"]')
    expect(panel.find('[data-testid="dashboard-period-comparison-metric-removed"]').exists()).toBe(false)
    expect(row.get('[data-testid="current-value"]').text()).toBe('30.25 万元')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('5.13 万元')
    expect(row.get('[data-testid="difference"]').text()).toBe('+25.13 万元')
    expect(row.get('[data-testid="percent-change"]').text()).toBe('+490.24%')

    panel.vm.downloadAnalysisSnapshot()
    expect(createObjectUrl).not.toHaveBeenCalled()
    expect(anchorClick).not.toHaveBeenCalled()

    await panel.setProps({ snapshotVisible: true })
    panel.vm.downloadAnalysisSnapshot()

    expect(createObjectUrl).toHaveBeenCalledOnce()
    expect(anchorClick).toHaveBeenCalledOnce()
    expect(downloadName).toBe('metricdeck-净收入分析-分析快照.html')
    const html = await readBlob(createObjectUrl.mock.calls[0][0] as Blob)
    expect(createObjectUrl.mock.calls[0][0]).toMatchObject({ type: 'text/html;charset=utf-8' })
    const document = new DOMParser().parseFromString(html, 'text/html')

    expect(document.querySelector('[data-testid="snapshot-dashboard-title"]')?.textContent).toBe('净收入分析')
    expect(document.querySelector('[data-testid="snapshot-filter"] dt')?.textContent).toBe('地区')
    expect(document.querySelector('[data-testid="snapshot-filter"] dd')?.textContent).toBe('华东')
    expect(document.querySelector('[data-testid="snapshot-current-range"]')?.textContent).toBe('2026-11-01 至 2026-11-30')
    expect(document.querySelector('[data-testid="snapshot-previous-range"]')?.textContent).toBe('2026-10-01 至 2026-10-01')
    const exportedMetric = document.querySelector('[data-testid="snapshot-metric"]')
    expect(document.querySelectorAll('[data-testid="snapshot-metric"]')).toHaveLength(1)
    expect(exportedMetric?.querySelector('h2')?.textContent).toBe(row.get('h3').text())
    expect(exportedMetric?.querySelector('.description')?.textContent).toBe(row.get('.dashboard-period-comparison__metric-heading p').text())
    for (const testId of ['current-value', 'previous-value', 'difference', 'percent-change']) {
      expect(exportedMetric?.querySelector(`[data-testid="${testId}"]`)?.textContent)
        .toBe(row.get(`[data-testid="${testId}"]`).text())
    }
    expect(Array.from(exportedMetric?.querySelectorAll('.notes p') ?? [], note => note.textContent))
      .toEqual(Array.from(row.findAll('.dashboard-period-comparison__details p'), note => note.text()))
    expect(html).not.toMatch(/500|removed/)
  })

  it('无效周期显示提示，修正后恢复自动上期及比较值', async () => {
    const panel = mountComparison([revenue], { startDate: '2026-11-30', endDate: '2026-11-01' })
    const row = panel.get('[data-testid="dashboard-period-comparison-metric-revenue"]')

    expectPreviousRange(panel, '', '')
    expect(row.get('[data-testid="comparison-status"]').text()).toContain('请填写有效的周期日期')
    expect(row.get('[data-testid="current-value"]').text()).toBe('暂无数据')

    await panel.setProps({ currentRange: november })
    expectPreviousRange(panel, '2026-10-01', '2026-10-31')
    expect(row.get('[data-testid="current-value"]').text()).toBe('60')
    await panel.get('[data-testid="dashboard-period-previous-end"]').setValue('2026-09-30')
    expect(row.get('[data-testid="comparison-status"]').text()).toContain('请填写有效的上期周期日期')
    expect(row.get('[data-testid="percent-change"]').text()).toBe('—')

    await panel.get('[data-testid="dashboard-period-previous-reset"]').trigger('click')
    expect(row.get('[data-testid="difference"]').text()).toBe('+30')
  })

  it('无指标状态可被辅助技术读取，日期输入保留分组与标签', () => {
    const panel = mountComparison([])
    const section = panel.get('[data-testid="dashboard-period-comparison"]')

    expect(section.attributes('aria-labelledby')).toBe(panel.get('h2').attributes('id'))
    expect(panel.get('[role="status"]').text()).toBe('当前看板没有可比较的指标。')
    expect(panel.findAll('fieldset').map(fieldset => fieldset.get('legend').text())).toEqual(['本期', '上期'])
    expect(panel.findAll('label').map(label => label.get('span').text())).toEqual(['开始日期', '结束日期', '开始日期', '结束日期'])
    expect(panel.findAll('label input[type="date"]')).toHaveLength(4)
    expect(panel.get('[data-testid="dashboard-period-previous-reset"]').attributes('type')).toBe('button')
  })

  it('区分上期数据缺失和实际为零', () => {
    const panel = mountComparison([
      makeMetric('missing', [{ date: '2026-10-31', value: null }, { date: '2026-11-30', value: 8 }]),
      makeMetric('zero', [{ date: '2026-10-31', value: 0 }, { date: '2026-11-30', value: 8 }])
    ])

    const missing = panel.get('[data-testid="dashboard-period-comparison-metric-missing"]')
    expect(missing.get('[data-testid="previous-value"]').text()).toBe('暂无数据')
    expect(missing.get('[data-testid="difference"]').text()).toBe('—')
    expect(missing.get('[data-testid="percent-change"]').text()).toBe('—')
    expect(missing.get('[data-testid="comparison-status"]').text()).toContain('上期暂无数据')

    const zero = panel.get('[data-testid="dashboard-period-comparison-metric-zero"]')
    expect(zero.get('[data-testid="previous-value"]').text()).toBe('0')
    expect(zero.get('[data-testid="difference"]').text()).toBe('+8')
    expect(zero.get('[data-testid="percent-change"]').text()).toBe('—')
    expect(zero.get('[data-testid="comparison-status"]').text()).toContain('上期数值为 0')
  })

  it('累计指标用每期开始前的最新快照计算增量', () => {
    const cumulative: KpiMetric = {
      ...makeMetric('cumulative', [
        { date: '2026-09-30', value: 80 },
        { date: '2026-10-01', value: 100 },
        { date: '2026-10-31', value: 120 },
        { date: '2026-11-01', value: 130 },
        { date: '2026-11-30', value: 180 }
      ]),
      cumulative: true
    }
    const panel = mountComparison([cumulative])

    const row = panel.get('[data-testid="dashboard-period-comparison-metric-cumulative"]')
    expect(row.get('[data-testid="current-value"]').text()).toBe('60')
    expect(row.get('[data-testid="previous-value"]').text()).toBe('40')
    expect(row.get('[data-testid="difference"]').text()).toBe('+20')
    expect(row.get('[data-testid="percent-change"]').text()).toBe('+50%')
  })
})
