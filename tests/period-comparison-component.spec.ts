import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/features/csv-scorecards/data'
import PeriodComparison from '../src/features/period-comparison/PeriodComparison.vue'

const table = parseCsv([
  'date,region,revenue',
  '2026-01-01,A,0',
  '2026-02-01,A,20'
].join('\n'))

const changeDriverTable = parseCsv([
  'date,region,channel,revenue,orders',
  '2026-01-01,A,Online,10,1',
  '2026-01-02,B,Retail,20,2',
  '2026-02-01,A,Retail,25,2',
  '2026-02-02,B,Online,30,3'
].join('\n'))

function mountPeriodComparison(options: { aggregation?: 'sum' | 'count' | 'average'; useChangeDriverTable?: boolean; comparisonMeasureColumns?: string[] } = {}) {
  return mount(PeriodComparison, {
    props: {
      table: options.useChangeDriverTable ? changeDriverTable : table,
      sourceName: 'comparison.csv',
      initialDateColumn: 'date',
      initialMeasureColumn: 'revenue',
      comparisonMeasureColumns: options.comparisonMeasureColumns,
      aggregation: options.aggregation ?? 'sum',
      defaultPeriod: options.useChangeDriverTable ? 2 : 1
    }
  })
}

async function setChangeDriverRanges(panel: ReturnType<typeof mountPeriodComparison>) {
  await panel.get('[data-testid="period-current-start"]').setValue('2026-02-01')
  await panel.get('[data-testid="period-current-end"]').setValue('2026-02-02')
  await panel.get('[data-testid="period-previous-start"]').setValue('2026-01-01')
  await panel.get('[data-testid="period-previous-end"]').setValue('2026-01-02')
}

describe('周期比较状态提示', () => {
  it('区分仅本期有值与两期均无值', async () => {
    const panel = mountPeriodComparison()

    expect(panel.get('[data-testid="period-previous-no-data"]').text()).toContain('对照期没有可计算的指标值')
    expect(panel.get('[data-testid="period-change"]').text()).toBe('不可比较')
    expect(panel.get('[data-testid="period-change-percent"]').text()).toBe('不可比较')

    await panel.get('[data-testid="period-current-start"]').setValue('2026-03-01')
    await panel.get('[data-testid="period-current-end"]').setValue('2026-03-01')
    await panel.get('[data-testid="period-previous-start"]').setValue('2026-03-02')
    await panel.get('[data-testid="period-previous-end"]').setValue('2026-03-02')

    expect(panel.get('[data-testid="period-no-data"]').text()).toContain('本期和对照期均没有可计算的指标值')
    expect(panel.get('[data-testid="period-change"]').text()).toBe('无数据')
    expect(panel.get('[data-testid="period-change-percent"]').text()).toBe('无数据')
  })

  it('对照期实际为零时说明变化百分比不适用', async () => {
    const panel = mountPeriodComparison()
    await panel.get('[data-testid="period-previous-start"]').setValue('2026-01-01')
    await panel.get('[data-testid="period-previous-end"]').setValue('2026-01-01')

    expect(panel.get('[data-testid="period-zero-baseline"]').text()).toContain('对照期值为 0，变化百分比不适用')
    expect(panel.get('[data-testid="period-change"]').text()).toBe('+20')
    expect(panel.get('[data-testid="period-change-percent"]').text()).toBe('不适用（对照值为 0）')
  })
})

describe('多指标周期比较', () => {
  it('按勾选指标展示两期总值和变化', async () => {
    const panel = mountPeriodComparison({ useChangeDriverTable: true, comparisonMeasureColumns: ['revenue', 'orders'] })
    await setChangeDriverRanges(panel)

    expect(panel.get('[data-testid="period-metric-comparison"]').text()).toContain('2 个指标')
    expect(panel.get('[data-testid="period-metric-revenue"]').text()).toContain('55')
    expect(panel.get('[data-testid="period-metric-revenue"]').text()).toContain('+25')
    expect(panel.get('[data-testid="period-metric-orders"]').text()).toContain('5')
    expect(panel.get('[data-testid="period-metric-orders"]').text()).toContain('+2')
  })

  it('只包含勾选指标，不把其他数值列加入比较', async () => {
    const panel = mountPeriodComparison({ useChangeDriverTable: true, comparisonMeasureColumns: ['orders'] })
    await setChangeDriverRanges(panel)

    expect(panel.find('[data-testid="period-metric-orders"]').exists()).toBe(true)
    expect(panel.find('[data-testid="period-metric-revenue"]').exists()).toBe(false)
    expect(panel.get('[data-testid="period-metric-comparison"]').text()).toContain('1 个指标')
  })

  it('没有勾选指标时不回退到原有单指标', async () => {
    const panel = mountPeriodComparison({ useChangeDriverTable: true, comparisonMeasureColumns: [] })
    await setChangeDriverRanges(panel)

    expect(panel.get('[data-testid="period-metric-comparison"]').text()).toContain('0 个指标')
    expect(panel.get('[data-testid="period-metric-comparison"]').text()).toContain('请至少勾选一个数值指标')
    expect(panel.get('[data-testid="period-export-csv"]').attributes('disabled')).toBeDefined()
  })
})

describe('周期比较变化来源', () => {
  it.each(['sum', 'count'] as const)('允许从%s指标进入变化来源', async (aggregation) => {
    const panel = mountPeriodComparison({ aggregation, useChangeDriverTable: true })
    await setChangeDriverRanges(panel)

    const openButton = panel.get('[data-testid="period-change-drivers-open"]')
    expect((openButton.element as HTMLButtonElement).disabled).toBe(false)
    await openButton.trigger('click')

    expect(panel.get('[data-testid="period-change-drivers"]').text()).toContain('分组变化合计')
    expect(panel.get('[data-testid="period-change-driver-reconciliation"]').text()).toContain('分组与总变化一致')
  })

  it('不为均值指标提供变化来源操作', async () => {
    const panel = mountPeriodComparison({ aggregation: 'average', useChangeDriverTable: true })
    await setChangeDriverRanges(panel)

    expect(panel.find('[data-testid="period-change-drivers-open"]').exists()).toBe(false)
    expect(panel.get('[data-testid="period-change-drivers-unavailable"]').text()).toContain('均值不可直接相加')
  })

  it('支持从分组变化进入筛选明细并返回', async () => {
    const panel = mountPeriodComparison({ useChangeDriverTable: true })
    await setChangeDriverRanges(panel)
    await panel.get('[data-testid="period-change-drivers-open"]').trigger('click')

    expect(panel.get('[data-testid="change-driver-group-A"]').text()).toContain('+15')
    await panel.get('[data-testid="change-driver-open-A"]').trigger('click')

    expect(panel.get('[data-testid="period-change-driver-detail"]').text()).toContain('region · A')
    const records = panel.findAll('[data-testid^="period-change-driver-record-"]')
    expect(records).toHaveLength(2)
    expect(records.map(record => record.text()).join(' ')).toContain('Online')
    expect(records.map(record => record.text()).join(' ')).toContain('Retail')

    await panel.get('[data-testid="period-change-driver-back"]').trigger('click')
    expect(panel.get('[data-testid="change-driver-group-A"]').exists()).toBe(true)

    await panel.get('[data-testid="period-change-drivers-close"]').trigger('click')
    expect(panel.find('[data-testid="period-change-drivers"]').exists()).toBe(false)
    expect(panel.get('[data-testid="period-change-drivers-open"]').exists()).toBe(true)
  })

  it('changing the dimension preserves the selected ranges and measure', async () => {
    const panel = mountPeriodComparison({ useChangeDriverTable: true })
    await setChangeDriverRanges(panel)
    await panel.get('[data-testid="period-measure-column"]').setValue('orders')
    await panel.get('[data-testid="period-dimension"]').setValue('channel')

    expect((panel.get('[data-testid="period-measure-column"]').element as HTMLSelectElement).value).toBe('orders')
    expect((panel.get('[data-testid="period-dimension"]').element as HTMLSelectElement).value).toBe('channel')
    expect((panel.get('[data-testid="period-current-start"]').element as HTMLInputElement).value).toBe('2026-02-01')
    expect((panel.get('[data-testid="period-current-end"]').element as HTMLInputElement).value).toBe('2026-02-02')
    expect((panel.get('[data-testid="period-previous-start"]').element as HTMLInputElement).value).toBe('2026-01-01')
    expect((panel.get('[data-testid="period-previous-end"]').element as HTMLInputElement).value).toBe('2026-01-02')
  })
})
