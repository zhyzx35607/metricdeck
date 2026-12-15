import { expect, test } from '@playwright/test'
import { cloneScenarioDataset } from '../src/data/presets'
import type { DashboardDataset } from '../src/types/dashboard'

test('指标详情允许独立选择对比周期并提示本期无数据', async ({ page }) => {
  test.setTimeout(90_000)
  const dataset = cloneScenarioDataset('revenue-example')
  dataset.kpis = dataset.kpis.map(metric => metric.id === 'metric-revenue' ? {
    ...metric,
    aggregation: 'sum',
    cumulative: false,
    unit: '单',
    observations: [
      { date: '2026-02-01', value: 4 },
      { date: '2026-02-02', value: null },
      { date: '2026-02-03', value: 6 },
      { date: '2026-03-08', value: 10 },
      { date: '2026-03-09', value: 20 }
    ]
  } : metric)

  await page.addInitScript(({ storageKey, initialDataset }) => {
    localStorage.setItem(storageKey, JSON.stringify(initialDataset))
  }, { storageKey: 'metricdeck.business-event-dashboard.v1', initialDataset: dataset })
  await page.goto('/')
  await page.getByTestId('metric-detail-open-metric-revenue').click()

  await page.getByTestId('comparison-current-start').fill('2026-03-08')
  await page.getByTestId('comparison-current-end').fill('2026-03-09')
  await page.getByTestId('comparison-previous-start').fill('2026-02-01')
  await page.getByTestId('comparison-previous-end').fill('2026-02-03')

  await expect(page.getByTestId('comparison-current-period')).toHaveText('2026-03-08 至 2026-03-09')
  await expect(page.getByTestId('comparison-previous-period')).toHaveText('2026-02-01 至 2026-02-03')
  await expect(page.getByTestId('comparison-current-value')).toHaveText('30 单')
  await expect(page.getByTestId('comparison-previous-value')).toHaveText('10 单')
  await expect(page.getByTestId('comparison-difference')).toHaveText('+20 单')
  await expect(page.getByTestId('comparison-change')).toHaveText('+200%')
  await expect(page.getByTestId('comparison-current-coverage-days')).toHaveText('已记录 2 / 2 天')
  await expect(page.getByTestId('comparison-current-coverage-values')).toHaveText('有效值 2 条 · 缺失值 0 条')
  await expect(page.getByTestId('comparison-previous-coverage-days')).toHaveText('已记录 3 / 3 天')
  await expect(page.getByTestId('comparison-previous-coverage-values')).toHaveText('有效值 2 条 · 缺失值 1 条')
  await expect(page.getByTestId('comparison-coverage-note')).toHaveText('已记录天数按日期去重；未记录日期不计为缺失值。')

  await page.reload()
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  await expect(page.getByTestId('comparison-previous-start')).toHaveValue('2026-02-01')
  await expect(page.getByTestId('comparison-previous-end')).toHaveValue('2026-02-03')

  await page.getByTestId('comparison-current-start').fill('2026-04-01')
  await page.getByTestId('comparison-current-end').fill('2026-04-02')

  await expect(page.getByTestId('comparison-current-value')).toHaveText('暂无数据')
  await expect(page.getByTestId('comparison-previous-value')).toHaveText('10 单')
  await expect(page.getByTestId('comparison-status')).toHaveText('本期暂无数据，无法计算变化比例。')
  await expect(page.getByTestId('comparison-current-coverage-days')).toHaveText('已记录 0 / 2 天')
  await expect(page.getByTestId('comparison-current-coverage-values')).toHaveText('有效值 0 条 · 缺失值 0 条')
  await expect(page.getByTestId('comparison-previous-period')).toHaveText('2026-02-01 至 2026-02-03')

  await page.getByTestId('comparison-previous-reset').click()
  await expect(page.getByTestId('comparison-previous-start')).toHaveValue('2026-03-30')
  await expect(page.getByTestId('comparison-previous-end')).toHaveValue('2026-03-31')
  await expect(page.getByTestId('comparison-previous-period')).toHaveText('2026-03-30 至 2026-03-31')

  await page.reload()
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  await expect(page.getByTestId('comparison-previous-start')).toHaveValue('2026-03-30')
  await expect(page.getByTestId('comparison-previous-end')).toHaveValue('2026-03-31')
})

test('指标详情本周与本月截至最新观测并对比前一完整周期', async ({ page }) => {
  test.setTimeout(90_000)
  await page.clock.setFixedTime(new Date('2026-03-12T12:00:00Z'))
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('open-studio-btn').click()

  const editor = page.getByTestId('json-editor-textarea')
  const dataset = JSON.parse(await editor.inputValue()) as DashboardDataset
  dataset.kpis = dataset.kpis.map(metric => metric.id === 'metric-revenue' ? {
    ...metric,
    aggregation: 'sum',
    cumulative: false,
    unit: '单',
    observations: [
      { date: '2026-02-01', value: 4 },
      { date: '2026-02-28', value: 6 },
      { date: '2026-03-02', value: 3 },
      { date: '2026-03-08', value: 10 },
      { date: '2026-03-09', value: 20 },
      { date: '2026-03-11', value: 25 }
    ]
  } : metric)
  await editor.fill(JSON.stringify(dataset, null, 2))
  await page.getByTestId('apply-json-btn').click()
  await page.getByTestId('metric-detail-open-metric-revenue').click()

  const dialog = page.getByTestId('metric-detail-dialog')
  const preset = dialog.getByTestId('comparison-current-preset')
  const currentPeriod = dialog.getByTestId('comparison-current-period')
  const previousPeriod = dialog.getByTestId('comparison-previous-period')
  const cutoff = dialog.getByTestId('comparison-current-cutoff')
  const currentValue = dialog.getByTestId('comparison-current-value')
  const previousValue = dialog.getByTestId('comparison-previous-value')

  await preset.selectOption('week')
  await expect(currentPeriod).toHaveText('2026-03-09 至 2026-03-11')
  await expect(previousPeriod).toHaveText('2026-03-02 至 2026-03-08')
  await expect(cutoff).toBeVisible()
  await expect(cutoff).toHaveText('本周未结束，截至 2026-03-11，日期范围 2026-03-09 至 2026-03-11')
  await expect(currentValue).toHaveText('45 单')
  await expect(previousValue).toHaveText('13 单')

  await preset.selectOption('month')
  await expect(currentPeriod).toHaveText('2026-03-01 至 2026-03-11')
  await expect(previousPeriod).toHaveText('2026-02-01 至 2026-02-28')
  await expect(cutoff).toBeVisible()
  await expect(cutoff).toHaveText('本月未结束，截至 2026-03-11，日期范围 2026-03-01 至 2026-03-11')
  await expect(currentValue).toHaveText('58 单')
  await expect(previousValue).toHaveText('10 单')
})
