import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'

test('创建、切换、重命名并删除仪表盘筛选预设', async ({ page }) => {
  test.setTimeout(60_000)

  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  const serverErrors: number[] = []
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('response', response => {
    if (response.status() >= 500) serverErrors.push(response.status())
  })

  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(
    resolve(process.cwd(), 'public/examples/region-month-sales.csv')
  )
  await expect(page.getByTestId('csv-file-name')).toContainText('region-month-sales.csv')

  await page.getByTestId('csv-date-column').selectOption('月份')
  await page.getByTestId('csv-period').selectOption('90')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('csv-measure-订单数').check()
  await page.getByTestId('monthly-target-dimension').selectOption('地区')
  await page.getByTestId('monthly-target-region').selectOption('华东')
  await page.getByTestId('dashboard-view-open').click()

  const dashboard = page.getByTestId('dashboard-views')
  const savePreset = async (name: string) => {
    await dashboard.getByTestId('dashboard-filter-preset-name').fill(name)
    await dashboard.getByTestId('dashboard-filter-preset-save').click()
    await expect(dashboard.locator('.dashboard-filter-preset').filter({ hasText: name })).toBeVisible()
  }
  const applyPreset = async (name: string) => {
    await dashboard.getByRole('button', { name: `应用筛选预设：${name}` }).click()
    await expect(dashboard.getByTestId('dashboard-filter-preset-active')).toHaveText(name)
  }
  const kpiValue = (measure: string) => dashboard.getByTestId(`view-card-kpi-${measure}`).locator('.metric-value')
  const chartPath = (measure: string) => dashboard.getByTestId(`view-card-chart-${measure}`).locator('.chart-series')

  await savePreset('华东 · 90 天')

  await page.getByTestId('csv-period').selectOption('30')
  await page.getByTestId('monthly-target-region').selectOption('华南')
  await savePreset('华南 · 30 天')

  await applyPreset('华东 · 90 天')
  await expect(kpiValue('销售额')).toHaveText('650')
  await expect(kpiValue('订单数')).toHaveText('10')
  const eastSalesChart = await chartPath('销售额').getAttribute('d')
  const eastOrdersChart = await chartPath('订单数').getAttribute('d')
  expect(eastSalesChart).toBeTruthy()
  expect(eastOrdersChart).toBeTruthy()

  await applyPreset('华南 · 30 天')
  await expect(kpiValue('销售额')).toHaveText('150')
  await expect(kpiValue('订单数')).toHaveText('2')
  const southSalesChart = await chartPath('销售额').getAttribute('d')
  const southOrdersChart = await chartPath('订单数').getAttribute('d')
  expect(southSalesChart).not.toBe(eastSalesChart)
  expect(southOrdersChart).not.toBe(eastOrdersChart)

  await applyPreset('华东 · 90 天')
  await expect(kpiValue('销售额')).toHaveText('650')
  await expect(kpiValue('订单数')).toHaveText('10')
  await expect(chartPath('销售额')).toHaveAttribute('d', eastSalesChart!)
  await expect(chartPath('订单数')).toHaveAttribute('d', eastOrdersChart!)

  await page.reload()
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('dashboard-view-open').click()
  const reloadedDashboard = page.getByTestId('dashboard-views')
  await reloadedDashboard.getByRole('button', { name: '应用筛选预设：华南 · 30 天' }).click()
  await expect(reloadedDashboard.getByTestId('dashboard-filter-preset-active')).toHaveText('华南 · 30 天')
  await expect(reloadedDashboard.getByTestId('view-card-kpi-销售额').locator('.metric-value')).toHaveText('150')
  await expect(reloadedDashboard.getByTestId('view-card-kpi-订单数').locator('.metric-value')).toHaveText('2')
  await expect(reloadedDashboard.getByTestId('view-card-chart-销售额').locator('.chart-series')).toHaveAttribute('d', southSalesChart!)
  await expect(reloadedDashboard.getByTestId('view-card-chart-订单数').locator('.chart-series')).toHaveAttribute('d', southOrdersChart!)

  await reloadedDashboard.getByRole('button', { name: '重命名筛选预设：华南 · 30 天' }).click()
  await page.getByTestId('dashboard-filter-preset-rename').fill('华南 · 月度复盘')
  await page.getByTestId('dashboard-filter-preset-rename-save').click()
  await expect(reloadedDashboard.locator('.dashboard-filter-preset').filter({ hasText: '华南 · 月度复盘' })).toBeVisible()
  await expect(reloadedDashboard.getByTestId('dashboard-filter-preset-active')).toHaveText('华南 · 月度复盘')

  await reloadedDashboard.getByRole('button', { name: '删除筛选预设：华东 · 90 天' }).click()
  await expect(reloadedDashboard.locator('.dashboard-filter-preset').filter({ hasText: '华东 · 90 天' })).toHaveCount(0)
  await expect(reloadedDashboard.locator('.dashboard-filter-preset')).toHaveCount(1)

  expect(consoleErrors).toEqual([])
  expect(pageErrors).toEqual([])
  expect(serverErrors).toEqual([])
})
