import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import CsvScorecards from '../src/features/csv-scorecards/CsvScorecards.vue'
import { dateValue, parseCsv, summarizeMetric, type CsvTable } from '../src/features/csv-scorecards/data'

describe('CSV scorecard calculations', () => {
  it('严格校验 ISO 日历日期并保留时间戳的 UTC 日期归一化', () => {
    expect(dateValue('2024-02-29')).toBe(Date.UTC(2024, 1, 29))
    expect(dateValue('2026-02-29')).toBeNull()
    expect(dateValue('2026-04-31')).toBeNull()
    expect(dateValue('2026-04-01T00:30:00+02:00')).toBe(Date.UTC(2026, 2, 31))
    expect(dateValue('Mar 31, 2026')).toBe(Date.UTC(2026, 2, 31))
  })

  it('parses quoted CSV fields and sums selected measures', () => {
    const table = parseCsv('date,revenue,region\n2025-01-01,1200,"North, West"\n2025-01-02,800,South')
    const summary = summarizeMetric(table, 'date', 'revenue', 'sum', 30)

    expect(table.rows[0]?.region).toBe('North, West')
    expect(summary?.currentValue).toBe(2000)
  })

  it('compares the selected period with the immediately preceding equal-length period', () => {
    const table: CsvTable = parseCsv([
      'date,signups',
      '2025-01-01,1',
      '2025-01-02,2',
      '2025-01-05,4',
      '2025-01-09,5',
      '2025-01-10,10',
      '2025-01-11,20',
      '2025-01-12,40',
      '2025-01-20,50',
      '2025-01-31,60',
      '2025-02-01,30',
      '2025-02-04,40',
      '2025-02-10,60'
    ].join('\n'))
    const week = summarizeMetric(table, 'date', 'signups', 'sum', 7)
    const month = summarizeMetric(table, 'date', 'signups', 'average', 30)

    expect(week?.currentValue).toBe(100)
    expect(week?.previousValue).toBe(90)
    expect(week?.changePercent).toBeCloseTo(11.111, 2)
    expect(week?.previousLabel).toContain('对比 7 天')
    expect(month?.currentValue).toBeCloseTo(46.667, 2)
    expect(month?.previousLabel).toContain('对比 30 天')
  })

  it('uses one reporting window when a measure has no value on the latest date', () => {
    const table = parseCsv([
      'date,signups,revenue',
      '2025-01-01,10,100',
      '2025-01-02,20,200',
      '2025-01-03,30,',
      '2025-01-04,40,400'
    ].join('\n'))
    const signups = summarizeMetric(table, 'date', 'signups', 'sum', 2)
    const revenue = summarizeMetric(table, 'date', 'revenue', 'sum', 2)

    expect(signups?.currentLabel).toBe(revenue?.currentLabel)
    expect(signups?.previousLabel).toBe(revenue?.previousLabel)
    expect(revenue?.currentValue).toBe(400)
  })
})

describe('筛选明细 CSV 下载', () => {
  afterEach(() => {
    localStorage.removeItem('metricdeck.csv-scorecards.v1')
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  async function exportRegion(region: string) {
    const csv = [
      '销售日,渠道,地区,销售额,订单,成本',
      '2026-01-01,门店,"华东, ""直营""",90,9,10',
      '2026-01-02,门店,"华东, ""直营""",10,,5',
      '2026-01-06,线上,华南,80,8,15',
      '2026-01-08,门店,"华东, ""直营""",20,2,6',
      '2026-01-08,线上,"华东, ""直营""",30,3,7',
      '2026-01-11,线上,华南,70,7,30',
      '无日期,门店,华北,40,4,8'
    ].join('\n')
    const panel = mount(CsvScorecards)
    onTestFinished(() => panel.unmount())
    const input = panel.get('[data-testid="csv-file-input"]')
    Object.defineProperty(input.element, 'files', { value: [{ name: 'sales.csv', text: async () => csv }] })
    await input.trigger('change')
    await flushPromises()
    await panel.get('[data-testid="csv-measure-销售额"]').setValue(true)
    await panel.get('[data-testid="csv-measure-订单"]').setValue(true)
    await panel.get('[data-testid="csv-period"]').setValue('7')
    await panel.get('[data-testid="monthly-target-dimension"]').setValue('地区')
    await panel.get('[data-testid="monthly-target-region"]').setValue(region)

    const createObjectURL = vi.fn().mockReturnValue('blob:details')
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL
      static revokeObjectURL = vi.fn()
    })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    await panel.get('[data-testid="csv-export-filtered-details"]').trigger('click')
    return { panel, createObjectURL, click }
  }

  it('按记分卡的地区和最近 7 天范围保留逐行明细，正确转义中文、逗号、引号和空值', async () => {
    const region = '华东, "直营"'
    const { panel, createObjectURL, click } = await exportRegion(region)
    expect(panel.get('[data-testid="csv-kpi-销售额"] .metric-value').text()).toBe('60')
    expect(click).toHaveBeenCalledOnce()
    expect(click.mock.contexts[0]).toMatchObject({ href: 'blob:details', download: 'sales-filtered-details.csv' })
    expect(createObjectURL).toHaveBeenCalledOnce()
    const csv = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsText(createObjectURL.mock.calls[0][0])
    })
    expect(csv).toContain('"华东, ""直营"""')
    const { headers, rows } = parseCsv(csv)
    expect(headers).toEqual(['日期（销售日）', '指标值（销售额）', '指标值（订单）', '业务维度（地区）'])
    expect(rows.map(row => Object.values(row))).toEqual([
      ['2026-01-02', '10', '', region],
      ['2026-01-08', '20', '2', region],
      ['2026-01-08', '30', '3', region]
    ])
  })

  it('筛选后没有有效日期时提示用户且不触发下载', async () => {
    const { panel, createObjectURL, click } = await exportRegion('华北')
    expect(panel.get('[data-testid="csv-filtered-details-empty"]').text()).toContain('没有包含有效日期的明细')
    expect(panel.get('[data-testid="csv-export-filtered-details"]').attributes('disabled')).toBeDefined()
    expect(createObjectURL).not.toHaveBeenCalled()
    expect(click).not.toHaveBeenCalled()
  })
})
