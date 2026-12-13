import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { parseCsv } from '../src/features/csv-scorecards/data'
import PeriodComparison from '../src/features/period-comparison/PeriodComparison.vue'

const table = parseCsv([
  'date,region,revenue',
  '2026-01-01,A,0',
  '2026-02-01,A,20'
].join('\n'))

function mountPeriodComparison() {
  return mount(PeriodComparison, {
    props: {
      table,
      sourceName: 'comparison.csv',
      initialDateColumn: 'date',
      initialMeasureColumn: 'revenue',
      aggregation: 'sum',
      defaultPeriod: 1
    }
  })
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

    expect(panel.get('[data-testid="period-zero-baseline"]').text()).toContain('对照期总值为 0，变化百分比不适用')
    expect(panel.get('[data-testid="period-change"]').text()).toBe('+20')
    expect(panel.get('[data-testid="period-change-percent"]').text()).toBe('不适用（对照值为 0）')
  })
})
