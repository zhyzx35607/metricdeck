import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'

test('基准对比统一不同单位并保留原值与日期筛选', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const openCsvScorecards = page.getByTestId('csv-scorecards-open')
  await expect(openCsvScorecards).toBeVisible({ timeout: 30_000 })
  await openCsvScorecards.click()
  await page.getByTestId('csv-file-input').setInputFiles(
    resolve(process.cwd(), 'public/examples/indexed-trends.csv')
  )
  await page.getByTestId('csv-date-column').selectOption('日期')

  for (const measure of ['浏览量', '订单量', '零基准值']) {
    await page.getByTestId(`csv-measure-${measure}`).check()
  }

  await expect(page.locator('[data-testid^="csv-kpi-"]')).toHaveCount(3)
  const period = page.getByTestId('csv-period')
  await period.selectOption('7')
  const originalValues = await page.locator('[data-testid^="csv-kpi-"] .metric-value').allTextContents()
  const indexedChart = page.getByTestId('csv-indexed-trend')
  await expect(indexedChart).toBeVisible()
  await indexedChart.getByTestId('trend-indexed-toggle').click()
  const baseline = indexedChart.getByTestId('trend-indexed-baseline')
  await expect(baseline).toHaveValue('2026-12-01')
  await baseline.selectOption('2026-12-02')
  await expect(indexedChart.locator('[data-series="浏览量"][data-date="2026-12-02"]')).toHaveAttribute('data-value', '100')
  await expect(indexedChart.locator('[data-series="订单量"][data-date="2026-12-02"]')).toHaveAttribute('data-value', '100')
  await baseline.selectOption('2026-12-01')

  const browserViewsAtBaseline = indexedChart.locator('[data-series="浏览量"][data-date="2026-12-01"]')
  const ordersAtBaseline = indexedChart.locator('[data-series="订单量"][data-date="2026-12-01"]')
  const browserViewsNextDay = indexedChart.locator('[data-series="浏览量"][data-date="2026-12-02"]')
  const ordersNextDay = indexedChart.locator('[data-series="订单量"][data-date="2026-12-02"]')

  await expect(browserViewsAtBaseline).toHaveAttribute('data-value', '100')
  await expect(ordersAtBaseline).toHaveAttribute('data-value', '100')
  await expect(browserViewsNextDay).toHaveAttribute('data-value', '120')
  await expect(ordersNextDay).toHaveAttribute('data-value', '80')
  await expect(browserViewsAtBaseline).toHaveAttribute('data-original-value', '1000')
  await expect(ordersAtBaseline).toHaveAttribute('data-original-value', '10')
  await expect(indexedChart.locator('[data-series="零基准值"]')).toHaveCount(0)
  await expect(indexedChart.getByTestId('trend-indexed-status')).toContainText('零基准值')
  await expect(indexedChart.getByTestId('trend-indexed-status')).toContainText('无法比较')

  const tooltip = page.getByTestId('trend-indexed-tooltip')
  await browserViewsNextDay.hover()
  await expect(tooltip.locator('[data-series="浏览量"]')).toContainText(/1,200\s*·\s*相对值 120/)
  await ordersNextDay.hover()
  await expect(tooltip.locator('[data-series="订单量"]')).toContainText(/8\s*·\s*相对值 80/)
  const screenshotPath = testInfo.outputPath('基准对比浏览器实跑.png')
  await indexedChart.screenshot({ path: screenshotPath })
  await testInfo.attach('基准对比浏览器实跑截图', {
    path: screenshotPath, contentType: 'image/png'
  })

  await indexedChart.getByTestId('trend-indexed-toggle').click()
  await expect(indexedChart.getByTestId('trend-indexed-svg')).toBeHidden()
  await expect(page.getByTestId('scorecard-chart')).toHaveCount(3)
  await expect(period).toHaveValue('7')
  expect(await page.locator('[data-testid^="csv-kpi-"] .metric-value').allTextContents()).toEqual(originalValues)
  for (const measure of ['浏览量', '订单量', '零基准值']) {
    await expect(page.getByTestId(`csv-measure-${measure}`)).toBeChecked()
  }
})
