import { expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test.use({ reducedMotion: 'reduce' })

function monitorBrowserErrors(page: Page): string[] {
  const errors: string[] = []
  page.on('console', message => {
    if (message.type() === 'error') errors.push(`console.error: ${message.text()}`)
  })
  page.on('pageerror', error => errors.push(`pageerror: ${error.message}`))
  page.on('response', response => {
    if (response.status() >= 500) errors.push(`HTTP ${response.status()}: ${response.url()}`)
  })
  return errors
}

test('dashboard-csv-export downloads current filtered KPI and derived observations', async ({ page }) => {
  test.setTimeout(90_000)
  const browserErrors = monitorBrowserErrors(page)
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('formula-builder-open').click()
  await page.getByTestId('formula-label').fill('Revenue, "per order"')
  await page.getByTestId('formula-metric-search').fill('季度收入')
  await page.getByTestId('formula-metric-metric-revenue').click()
  await page.getByTestId('formula-operator-divide').click()
  await page.getByTestId('formula-metric-search').fill('季度订单')
  await page.getByTestId('formula-metric-metric-orders').click()
  await expect(page.getByTestId('formula-expression')).toHaveValue('{metric-revenue} / {metric-orders}')
  await page.getByTestId('formula-format').selectOption('currency')
  await expect(page.getByTestId('formula-preview-value')).toContainText('$90.00')
  await page.getByTestId('formula-save').click()

  await page.getByTestId('derived-date-start').fill('2026-10-01')
  await page.getByTestId('derived-date-end').fill('2026-10-31')
  await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-10-01')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-10-31')
  const scorecard = page.getByTestId('derived-scorecard-derived-revenue-per-order')
  await expect(scorecard).toBeVisible()
  await expect(scorecard.locator('.derived-metric-value')).toContainText('91.80')
  const revenueValue = page.locator('[data-testid="kpi-ticker-card"][data-metric-id="metric-revenue"]').getByTestId('kpi-display-value')
  const ordersValue = page.locator('[data-testid="kpi-ticker-card"][data-metric-id="metric-orders"]').getByTestId('kpi-display-value')
  await expect(revenueValue).toHaveText('280,000')
  await expect(ordersValue).toHaveText('3,050')

  const exportButton = page.getByTestId('dashboard-csv-export')
  await expect(exportButton).toBeEnabled()
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  expect(download.suggestedFilename()).toBe('metricdeck-revenue-example-2026-10-01_2026-10-31.csv')

  const csv = (await readFile(await download.path())).toString('utf8')
  expect(csv.startsWith('\uFEFF日期,指标,指标值,单位\r\n')).toBe(true)
  expect(csv).toContain('2026-10-31,季度收入,280000,$')
  expect(csv).toContain('2026-10-31,季度订单,3050,单')
  expect(csv).toMatch(/2026-10-31,"Revenue, ""per order""",91\.8\d*,\$/)

  const rows = csv.slice(1).split('\r\n').slice(1)
  expect(rows.length).toBeGreaterThan(0)
  expect(rows.every(row => row.slice(0, 10) >= '2026-10-01' && row.slice(0, 10) <= '2026-10-31')).toBe(true)

  await page.getByTestId('derived-date-start').fill('2026-12-11')
  await page.getByTestId('derived-date-end').fill('2026-12-15')
  await expect(exportButton).toBeDisabled()
  await expect(exportButton).toHaveAttribute('title', '当前日期范围内没有可导出的有日期观测')
  await expect(revenueValue).toHaveText('—')
  await expect(ordersValue).toHaveText('—')

  const clearFilter = page.getByTestId('derived-date-clear')
  await clearFilter.click()
  await expect(page.getByTestId('derived-date-start')).toHaveValue('')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('')
  await expect(clearFilter).toBeDisabled()
  await expect(exportButton).toBeEnabled()
  await expect(exportButton).toHaveAttribute('title', '导出当前日期范围内的 KPI 与派生指标观测')
  await expect(revenueValue).toHaveText('720,000')
  await expect(ordersValue).toHaveText('8,000')
  await expect(scorecard.locator('.derived-metric-value')).toContainText('90.00')
  expect(browserErrors).toEqual([])
})
