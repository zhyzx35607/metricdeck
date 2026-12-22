import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../src/App.vue'
import { cloneScenarioDataset } from '../src/data/presets'
import type { ScenarioId } from '../src/types/dashboard'

const dateRangeStorageKey = 'metricdeck.derived-date-ranges.v1'
const dashboardStorageKey = 'metricdeck.business-event-dashboard.v1'
const comparisonRangeStorageKey = 'metricdeck.metric-comparison-previous-ranges.v1'
const emptyRange = { startDate: '', endDate: '' }
const sharedRange = { startDate: '2026-10-31', endDate: '2026-12-01' }
const sharedQuery = '?scenario=revenue-example&startDate=2026-10-31&endDate=2026-12-01&focusedTrendMetricId=metric-visitors'
let dashboard: VueWrapper | undefined

async function mountDashboard(query: string) {
  window.history.replaceState(null, '', `/${query}`)
  dashboard = mount(App, { global: { stubs: { Teleport: true } } })
  await nextTick()
  return dashboard
}

function savedDateRange(scenario: ScenarioId) {
  return JSON.parse(localStorage.getItem(dateRangeStorageKey) ?? '{}')[scenario]
}

function assertRevenuePerOrder(wrapper: VueWrapper, value: string, operands: string) {
  const card = wrapper.get('[data-testid="derived-scorecard-derived-revenue-per-order"]')
  expect(card.get('.derived-metric-value').text()).toBe(`${value} $`)
  expect(card.get('.derived-metric-ratio').text()).toBe(operands)
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(dashboardStorageKey, JSON.stringify(cloneScenarioDataset('smart-campus')))
  localStorage.setItem(dateRangeStorageKey, JSON.stringify({
    'smart-campus': { startDate: '2026-12-01', endDate: '2026-12-15' },
    'revenue-example': { startDate: '2026-10-01', endDate: '2026-10-31' }
  }))
  localStorage.setItem('metricdeck.derived-metrics.v1', JSON.stringify([{
    id: 'derived-revenue-per-order', label: '客单价', formula: '{metric-revenue} / {metric-orders}',
    format: 'currency', scenarioId: 'revenue-example'
  }]))
})

afterEach(() => {
  dashboard?.unmount()
  dashboard = undefined
  delete (HTMLDialogElement.prototype as HTMLDialogElement & { showModal?: () => void }).showModal
  localStorage.clear()
  window.history.replaceState(null, '', '/')
  vi.unstubAllGlobals()
})

describe('main dashboard view links', () => {
  it('applies shared filters before the first dashboard render', () => {
    window.history.replaceState(null, '', `/${sharedQuery}`)
    dashboard = mount(App, { global: { stubs: { Teleport: true } } })

    expect(dashboard.get('.deck-main-title').text()).toBe('Northstar 收入与成本目标')
    expect((dashboard.get('[data-testid="derived-date-start"]').element as HTMLInputElement).value).toBe(sharedRange.startDate)
    expect((dashboard.get('[data-testid="derived-date-end"]').element as HTMLInputElement).value).toBe(sharedRange.endDate)
    expect(dashboard.get('[data-testid="spark-trend-chart"] .panel-title').text()).toBe('季度访客趋势')
    assertRevenuePerOrder(dashboard, '91.43', '季度收入 640,000 ÷ 季度订单 7,000')
  })

  it('restores scenario, dates, and focused metric over persisted state and after remount', async () => {
    let wrapper = await mountDashboard(sharedQuery)

    for (let mountIndex = 0; mountIndex < 2; mountIndex += 1) {
      expect(wrapper.get('.deck-main-title').text()).toBe('Northstar 收入与成本目标')
      expect((wrapper.get('[data-testid="derived-date-start"]').element as HTMLInputElement).value).toBe(sharedRange.startDate)
      expect((wrapper.get('[data-testid="derived-date-end"]').element as HTMLInputElement).value).toBe(sharedRange.endDate)
      expect(wrapper.get('[data-testid="spark-trend-chart"] .panel-title').text()).toBe('季度访客趋势')
      expect(wrapper.find('[data-testid="trend-reset-focus"]').exists()).toBe(true)
      expect(savedDateRange('revenue-example')).toEqual(sharedRange)
      expect(savedDateRange('smart-campus')).toEqual({ startDate: '2026-12-01', endDate: '2026-12-15' })
      assertRevenuePerOrder(wrapper, '91.43', '季度收入 640,000 ÷ 季度订单 7,000')
      if (mountIndex === 0) {
        await wrapper.get('[data-testid="derived-date-start"]').setValue('2026-10-01')
        await wrapper.get('[data-testid="derived-date-end"]').setValue('2026-10-31')
        await wrapper.get('[data-testid="trend-reset-focus"]').trigger('click')
        assertRevenuePerOrder(wrapper, '91.80', '季度收入 280,000 ÷ 季度订单 3,050')
        wrapper.unmount()
        dashboard = undefined
        wrapper = await mountDashboard(sharedQuery)
      }
    }
  })

  it.each(['smart-campus', 'revenue-example'] as const)('clears omitted filters when restoring over a saved %s dashboard', async savedScenario => {
    localStorage.setItem(dashboardStorageKey, JSON.stringify(cloneScenarioDataset(savedScenario)))

    const wrapper = await mountDashboard('?scenario=revenue-example')

    expect(wrapper.get('.deck-main-title').text()).toBe('Northstar 收入与成本目标')
    expect((wrapper.get('[data-testid="derived-date-start"]').element as HTMLInputElement).value).toBe('')
    expect((wrapper.get('[data-testid="derived-date-end"]').element as HTMLInputElement).value).toBe('')
    expect(wrapper.find('[data-testid="trend-reset-focus"]').exists()).toBe(false)
    expect(savedDateRange('revenue-example')).toEqual(emptyRange)
    assertRevenuePerOrder(wrapper, '90.00', '季度收入 720,000 ÷ 季度订单 8,000')
  })

  it.each([
    ['?scenario=unknown', 'smart-campus', '链接中的场景无效，已显示默认场景。'],
    ['?scenario=revenue-example&scenario=smart-campus', 'smart-campus', '链接中的场景无效，已显示默认场景。'],
    ['?scenario=revenue-example&startDate=2026-02-30', 'revenue-example', '链接中的日期范围无效或不适用于当前数据，已显示该场景的完整数据。'],
    ['?scenario=revenue-example&startDate=2026-10-31&startDate=2026-11-01', 'revenue-example', '链接中的日期范围无效或不适用于当前数据，已显示该场景的完整数据。'],
    ['?scenario=revenue-example&startDate=2026-12-01&endDate=2026-10-01', 'revenue-example', '链接中的日期范围无效或不适用于当前数据，已显示该场景的完整数据。'],
    ['?scenario=revenue-example&focusedTrendMetricId=unknown', 'revenue-example', '链接中的指标筛选无效，已忽略该筛选。'],
    ['?scenario=revenue-example&focusedTrendMetricId=metric-visitors&focusedTrendMetricId=metric-visitors', 'revenue-example', '链接中的指标筛选无效，已忽略该筛选。']
  ] as const)('falls back deterministically for %s', async (query, scenario, message) => {
    const wrapper = await mountDashboard(query)

    expect(wrapper.get('.deck-main-title').text()).toBe(cloneScenarioDataset(scenario).title)
    expect(wrapper.get('[data-testid="dashboard-copy-view-status"]').text()).toBe(message)
    expect(wrapper.find('[data-testid="trend-reset-focus"]').exists()).toBe(false)
    expect(savedDateRange(scenario)).toEqual(emptyRange)
    if (scenario === 'revenue-example') {
      assertRevenuePerOrder(wrapper, '90.00', '季度收入 720,000 ÷ 季度订单 8,000')
    }
  })

  it('copies only the current view filters and omits filters after they are cleared', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })
    const wrapper = await mountDashboard(`${sharedQuery}&unrelated=discard#unrelated`)

    await wrapper.get('[data-testid="dashboard-copy-view-link"]').trigger('click')

    expect(wrapper.get('[data-testid="dashboard-copy-view-status"]').text()).toBe('视图链接已复制。')
    const filteredUrl = new URL(writeText.mock.calls[0]![0] as string)
    expect(filteredUrl.origin).toBe(window.location.origin)
    expect(filteredUrl.hash).toBe('')
    expect([...filteredUrl.searchParams.entries()]).toEqual([
      ['scenario', 'revenue-example'],
      ['startDate', sharedRange.startDate],
      ['endDate', sharedRange.endDate],
      ['focusedTrendMetricId', 'metric-visitors']
    ])

    await wrapper.get('[data-testid="derived-date-clear"]').trigger('click')
    await wrapper.get('[data-testid="trend-reset-focus"]').trigger('click')
    await wrapper.get('[data-testid="dashboard-copy-view-link"]').trigger('click')

    const unfilteredUrl = new URL(writeText.mock.calls[1]![0] as string)
    expect([...unfilteredUrl.searchParams.entries()]).toEqual([['scenario', 'revenue-example']])
    expect(unfilteredUrl.hash).toBe('')
    assertRevenuePerOrder(wrapper, '90.00', '季度收入 720,000 ÷ 季度订单 8,000')
  })

  it('restores a shared metric comparison over persisted date ranges', async () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) {
      this.open = true
    })
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal })
    localStorage.setItem(comparisonRangeStorageKey, JSON.stringify({
      'revenue-example:metric-revenue': { startDate: '2026-09-01', endDate: '2026-09-30' }
    }))

    const wrapper = await mountDashboard(
      '?scenario=revenue-example&startDate=2026-11-01&endDate=2026-12-01&comparisonMetricId=metric-revenue&comparisonStartDate=2026-10-01&comparisonEndDate=2026-10-31'
    )
    await flushPromises()

    expect(showModal).toHaveBeenCalledOnce()
    expect(savedDateRange('revenue-example')).toEqual({ startDate: '2026-11-01', endDate: '2026-12-01' })
    expect(JSON.parse(localStorage.getItem(comparisonRangeStorageKey) ?? '{}')['revenue-example:metric-revenue'])
      .toEqual({ startDate: '2026-10-01', endDate: '2026-10-31' })
    expect((wrapper.get('[data-testid="comparison-current-start"]').element as HTMLInputElement).value).toBe('2026-11-01')
    expect((wrapper.get('[data-testid="comparison-current-end"]').element as HTMLInputElement).value).toBe('2026-12-01')
    expect((wrapper.get('[data-testid="comparison-previous-start"]').element as HTMLInputElement).value).toBe('2026-10-01')
    expect((wrapper.get('[data-testid="comparison-previous-end"]').element as HTMLInputElement).value).toBe('2026-10-31')
    const comparisonPanel = wrapper.get('[data-testid="metric-comparison-panel"]')
    expect(comparisonPanel.get('[data-testid="comparison-current-value"]').text()).toBe('360,000 $')
    expect(comparisonPanel.get('[data-testid="comparison-previous-value"]').text()).toBe('280,000 $')
    expect(comparisonPanel.get('[data-testid="comparison-difference"]').text()).toBe('+80,000 $')
    expect(comparisonPanel.get('[data-testid="comparison-change"]').text()).toBe('+28.57%')
  })

  it('restores a shared metric comparison with an unavailable previous period', async () => {
    const showModal = vi.fn(function (this: HTMLDialogElement) {
      this.open = true
    })
    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal })

    const wrapper = await mountDashboard(
      '?scenario=revenue-example&startDate=2026-11-01&endDate=2026-12-01&comparisonMetricId=metric-cost-per-order&comparisonStartDate=2026-10-01&comparisonEndDate=2026-10-31'
    )
    await flushPromises()

    expect(showModal).toHaveBeenCalledOnce()
    const comparisonPanel = wrapper.get('[data-testid="metric-comparison-panel"]')
    expect(comparisonPanel.get('[data-testid="comparison-current-value"]').text()).toBe('15.80 $ / 单')
    expect(comparisonPanel.get('[data-testid="comparison-previous-value"]').text()).toBe('暂无数据')
    expect(comparisonPanel.get('[data-testid="comparison-difference"]').text()).toBe('—')
    expect(comparisonPanel.get('[data-testid="comparison-change"]').text()).toBe('—')
    expect(comparisonPanel.get('[data-testid="comparison-status"]').text()).toBe('上期暂无数据，无法计算变化比例。')
  })
})
