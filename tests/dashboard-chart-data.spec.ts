import { enableAutoUnmount, mount, type DOMWrapper } from '@vue/test-utils'
import { afterEach, describe, expect, it } from 'vitest'
import DashboardViews from '../src/features/dashboard-views/DashboardViews.vue'
import type { ScorecardTrendPoint, SnapshotMetric } from '../src/features/csv-scorecards/snapshot'
import type { DashboardFilters } from '../src/features/dashboard-views/views'

enableAutoUnmount(afterEach)

const metricId = 'revenue-id'

function makePoint(date: string, value: number | null): ScorecardTrendPoint {
  return { date, value, movingAverage: 99999, daysIncluded: 7 }
}

function makeMetric(overrides: Partial<SnapshotMetric> = {}): SnapshotMetric {
  return {
    id: metricId,
    column: '净收入',
    format: 'currency',
    summary: {
      currentValue: 1234.567891,
      previousValue: 100,
      changePercent: 1134.567891,
      currentLabel: '本期',
      previousLabel: '上期',
      trend: [{ label: '摘要中的其他数据', value: 88888 }]
    },
    chartTrend: [
      makePoint('2026-12-01', 1234.567891),
      makePoint('2026-12-02', -12.3456789),
      makePoint('2026-12-03', 0),
      makePoint('2026-12-04', null)
    ],
    ...overrides
  }
}

function makeFilters(overrides: Partial<DashboardFilters> = {}): DashboardFilters {
  return {
    dateColumn: '交易日期',
    selectedMeasures: [metricId],
    aggregation: 'sum',
    period: 7,
    dimensionColumn: '地区',
    dimensionValue: '华东',
    ...overrides
  }
}

function mountDashboard(metrics = [makeMetric()], filters = makeFilters()) {
  return mount(DashboardViews, {
    props: { metrics, filters, views: [], activeViewId: null }
  })
}

function chartCard(wrapper: ReturnType<typeof mountDashboard>, id = metricId) {
  return wrapper.get(`[data-testid="view-card-chart-${id}"]`)
}

function tableRows(card: DOMWrapper<Element>): string[][] {
  return card.findAll('[data-testid="dashboard-chart-data-table"] tbody tr')
    .map(row => row.findAll('td').map(cell => cell.text()))
}

describe('仪表盘图表数据', () => {
  it('展开实际图表数据，保留日期、原始精度、零值和空值，不使用摘要或移动平均', async () => {
    const wrapper = mountDashboard()
    const card = chartCard(wrapper)

    expect(card.find('[data-testid="dashboard-chart-data"]').exists()).toBe(false)
    await card.get('[data-testid="dashboard-chart-data-toggle"]').trigger('click')

    expect(card.find('[data-testid="dashboard-chart-data"]').exists()).toBe(true)
    expect(card.findAll('thead th').map(header => header.text())).toEqual([
      '交易日期', '数据点', '指标', '数值', '聚合方式', '筛选维度', '筛选值', '数据范围'
    ])
    const rows = tableRows(card)
    expect(rows.map(row => row.slice(0, 4))).toEqual([
      ['2026-12-01', '2026-12-01', '净收入', '1234.567891'],
      ['2026-12-02', '2026-12-02', '净收入', '-12.3456789'],
      ['2026-12-03', '2026-12-03', '净收入', '0'],
      ['2026-12-04', '2026-12-04', '净收入', '']
    ])
    expect(rows.every(row => /^(求和|SUM|sum)$/.test(row[4] ?? ''))).toBe(true)
    expect(rows.map(row => row.slice(5))).toEqual(Array.from({ length: 4 }, () => [
      '地区', '华东', '图表聚合数据（非原始明细）'
    ]))
    expect(JSON.parse(card.attributes('data-chart-points'))).toEqual([
      { date: '2026-12-01', label: '2026-12-01', value: 1234.567891 },
      { date: '2026-12-02', label: '2026-12-02', value: -12.3456789 },
      { date: '2026-12-03', label: '2026-12-03', value: 0 },
      { date: '2026-12-04', label: '2026-12-04', value: null }
    ])
    expect(card.get<HTMLButtonElement>('[data-testid="dashboard-chart-data-download"]').element.disabled).toBe(false)

    await card.get('[data-testid="dashboard-chart-data-toggle"]').trigger('click')
    expect(card.find('[data-testid="dashboard-chart-data"]').exists()).toBe(false)
  })

  it('已展开表格随指标和筛选变化更新，保留展开状态并与柱状图共用数据', async () => {
    const wrapper = mountDashboard()
    const card = chartCard(wrapper)
    await card.get('[data-testid="dashboard-chart-data-toggle"]').trigger('click')

    await wrapper.setProps({
      metrics: [makeMetric({
        column: '退款后收入',
        chartTrend: [makePoint('2026-12-08', 0.123456789012345), makePoint('2026-12-09', 0)]
      })],
      filters: makeFilters({
        dateColumn: '结算日期',
        aggregation: 'average',
        period: 30,
        dimensionColumn: '渠道',
        dimensionValue: '线上',
        chartTypes: { [metricId]: 'bar' }
      })
    })

    expect(card.find('[data-testid="dashboard-chart-data"]').exists()).toBe(true)
    expect(card.get('thead th').text()).toBe('结算日期')
    const rows = tableRows(card)
    expect(rows.map(row => row.slice(0, 4))).toEqual([
      ['2026-12-08', '2026-12-08', '退款后收入', '0.123456789012345'],
      ['2026-12-09', '2026-12-09', '退款后收入', '0']
    ])
    expect(rows.every(row => /^(平均值?|AVG|average)$/.test(row[4] ?? ''))).toBe(true)
    expect(rows.every(row => row[5] === '渠道' && row[6] === '线上')).toBe(true)
    expect(card.findAll('.chart-bar')).toHaveLength(rows.length)
  })

  it('旧版摘要趋势保留数据点标签和百分比原值，不编造日期', async () => {
    const metric = makeMetric({
      id: undefined,
      column: '毛利率',
      format: 'percent',
      chartTrend: undefined,
      summary: {
        currentValue: 0.375123456789,
        previousValue: 0,
        changePercent: null,
        currentLabel: '本期',
        previousLabel: '上期',
        trend: [{ label: '第 1 期', value: 0.375123456789 }, { label: '第 2 期', value: 0 }]
      }
    })
    const wrapper = mountDashboard([metric], makeFilters({ dateColumn: '', selectedMeasures: ['毛利率'] }))
    const card = chartCard(wrapper, '毛利率')
    await card.get('[data-testid="dashboard-chart-data-toggle"]').trigger('click')

    expect(card.get('thead th').text()).toBe('日期')
    expect(tableRows(card).map(row => row.slice(0, 4))).toEqual([
      ['', '第 1 期', '毛利率', '0.375123456789'],
      ['', '第 2 期', '毛利率', '0']
    ])
    expect(tableRows(card).map(row => row.slice(4))).toEqual(Array.from({ length: 2 }, () => [
      '派生计算（场景指标）', '不适用（场景指标）', '不适用（场景指标）', '图表聚合数据（非原始明细）'
    ]))
    expect(JSON.parse(card.attributes('data-chart-points'))).toEqual([
      { date: '', label: '第 1 期', value: 0.375123456789 },
      { date: '', label: '第 2 期', value: 0 }
    ])
  })

  it.each([
    { name: '显式空趋势', points: [] },
    { name: '全为空值', points: [makePoint('2026-12-01', null)] },
    {
      name: '全为非有限值',
      points: [makePoint('2026-12-01', Number.NaN), makePoint('2026-12-02', Number.POSITIVE_INFINITY), makePoint('2026-12-03', Number.NEGATIVE_INFINITY)]
    }
  ])('$name 显示空态并禁用下载，不回退到有数据的摘要', async ({ points }) => {
    const wrapper = mountDashboard([makeMetric({ chartTrend: points })])
    const card = chartCard(wrapper)
    await card.get('[data-testid="dashboard-chart-data-toggle"]').trigger('click')

    expect(card.get('[data-testid="dashboard-chart-data-empty"]').text()).toBe('当前图表暂无有效数据，请调整筛选或时间范围。')
    expect(card.get<HTMLButtonElement>('[data-testid="dashboard-chart-data-download"]').element.disabled).toBe(true)
    expect(tableRows(card)).toHaveLength(points.length)
    expect(tableRows(card).every(row => row[3] === '')).toBe(true)
    expect(card.text()).not.toContain('摘要中的其他数据')
  })

  it('事件定位与清除定位时，已展开表格始终跟随实际绘制的数据点', async () => {
    const dates = ['2026-12-01', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07']
    const wrapper = mountDashboard([makeMetric({
      chartTrend: dates.map((date, index) => makePoint(date, index + 1))
    })])
    await wrapper.setProps({
      businessEvents: {
        hidden: false,
        events: [{
          id: 'promotion',
          title: '促销上线',
          startDate: '2026-12-04',
          endDate: '2026-12-04',
          color: '#f59e0b',
          description: '',
          metricIds: [metricId]
        }]
      }
    })
    const card = chartCard(wrapper)
    await card.get('[data-testid="dashboard-chart-data-toggle"]').trigger('click')
    expect(tableRows(card).map(row => row[0])).toEqual(dates)

    await wrapper.get('.event-item-actions button').trigger('click')

    const focusedDates = ['2026-12-03', '2026-12-04', '2026-12-05']
    expect(tableRows(card).map(row => row[0])).toEqual(focusedDates)
    expect(card.findAll('.chart-dot')).toHaveLength(focusedDates.length)
    expect(JSON.parse(card.attributes('data-chart-points')).map((point: { date: string }) => point.date)).toEqual(focusedDates)

    await wrapper.get('.event-location button').trigger('click')
    expect(tableRows(card).map(row => row[0])).toEqual(dates)
    expect(card.findAll('.chart-dot')).toHaveLength(dates.length)
  })

  it('切换图表只展开当前指标的数据，避免串用其他指标', async () => {
    const wrapper = mountDashboard([
      makeMetric(),
      makeMetric({ id: 'orders-id', column: '订单数', chartTrend: [makePoint('2026-12-10', 42)] })
    ], makeFilters({ selectedMeasures: [metricId, 'orders-id'] }))
    const revenueCard = chartCard(wrapper)
    const ordersCard = chartCard(wrapper, 'orders-id')

    await revenueCard.get('[data-testid="dashboard-chart-data-toggle"]').trigger('click')
    expect(revenueCard.find('[data-testid="dashboard-chart-data"]').exists()).toBe(true)
    expect(ordersCard.find('[data-testid="dashboard-chart-data"]').exists()).toBe(false)

    await ordersCard.get('[data-testid="dashboard-chart-data-toggle"]').trigger('click')
    expect(revenueCard.find('[data-testid="dashboard-chart-data"]').exists()).toBe(false)
    expect(tableRows(ordersCard).map(row => row.slice(0, 4))).toEqual([
      ['2026-12-10', '2026-12-10', '订单数', '42']
    ])
  })
})
