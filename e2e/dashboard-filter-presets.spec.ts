import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'

test('保存、切换并重载两组仪表盘筛选预设', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  const fileChooserPromise = page.waitForEvent('filechooser')
  await page.getByText('选择 CSV 文件').click()
  const fileChooser = await fileChooserPromise
  await fileChooser.setFiles(resolve(process.cwd(), 'public/examples/region-month-sales.csv'))
  await page.getByTestId('csv-date-column').selectOption('月份')
  await page.getByTestId('csv-period').selectOption('90')
  for (const measure of ['销售额', '订单数']) {
    await page.getByTestId(`csv-measure-${measure}`).check()
  }
  await page.getByTestId('monthly-target-dimension').selectOption('地区')
  await page.getByTestId('monthly-target-region').selectOption('华东')
  await page.getByTestId('dashboard-view-open').click()

  const dashboard = page.getByTestId('dashboard-views')
  const savePreset = async (name: string) => {
    await page.getByTestId('dashboard-filter-preset-name').fill(name)
    await page.getByTestId('dashboard-filter-preset-save').click()
    await expect(dashboard.locator('.dashboard-filter-preset').filter({ hasText: name })).toBeVisible()
  }
  const applyPreset = async (name: string) => {
    await dashboard.getByRole('button', { name: `应用筛选预设：${name}` }).click()
    await expect(dashboard.getByTestId('dashboard-filter-preset-active')).toHaveText(name)
  }
  const kpiValue = (measure: string) => dashboard.getByTestId(`view-card-kpi-${measure}`).locator('.metric-value')
  const chartPath = (measure: string) => dashboard.getByTestId(`view-card-chart-${measure}`).locator('.chart-series').getAttribute('d')

  await savePreset('华东 · 90 天')
  await applyPreset('华东 · 90 天')
  await expect(kpiValue('销售额')).toHaveText('650')
  await expect(kpiValue('订单数')).toHaveText('10')
  const eastSalesChart = await chartPath('销售额')
  const eastOrdersChart = await chartPath('订单数')

  await page.getByTestId('csv-period').selectOption('30')
  await page.getByTestId('monthly-target-region').selectOption('华南')
  await savePreset('华南 · 30 天')
  await applyPreset('华南 · 30 天')
  await expect(kpiValue('销售额')).toHaveText('150')
  await expect(kpiValue('订单数')).toHaveText('2')
  expect(await chartPath('销售额')).not.toBe(eastSalesChart)
  expect(await chartPath('订单数')).not.toBe(eastOrdersChart)

  await page.reload()
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('dashboard-view-open').click()
  const reloadedDashboard = page.getByTestId('dashboard-views')
  await reloadedDashboard.getByRole('button', { name: '应用筛选预设：华南 · 30 天' }).click()
  await expect(reloadedDashboard.getByTestId('dashboard-filter-preset-active')).toHaveText('华南 · 30 天')
  await expect(reloadedDashboard.getByTestId('view-card-kpi-销售额').locator('.metric-value')).toHaveText('150')
  await expect(reloadedDashboard.getByTestId('view-card-kpi-订单数').locator('.metric-value')).toHaveText('2')

  await reloadedDashboard.getByRole('button', { name: '重命名筛选预设：华南 · 30 天' }).click()
  await page.getByTestId('dashboard-filter-preset-rename').fill('华南 · 月度复盘')
  await page.getByTestId('dashboard-filter-preset-rename-save').click()
  await expect(reloadedDashboard.locator('.dashboard-filter-preset').filter({ hasText: '华南 · 月度复盘' })).toBeVisible()
  await reloadedDashboard.getByRole('button', { name: '删除筛选预设：华东 · 90 天' }).click()
  await expect(reloadedDashboard.locator('.dashboard-filter-preset').filter({ hasText: '华东 · 90 天' })).toHaveCount(0)
  await expect(reloadedDashboard.locator('.dashboard-filter-preset').filter({ hasText: '华南 · 月度复盘' })).toBeVisible()
})
