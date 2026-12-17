import { errors, expect, test, type Page } from '@playwright/test'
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

  const dateFilter = page.getByTestId('derived-date-filter')
  const startDate = page.getByTestId('derived-date-start')
  const endDate = page.getByTestId('derived-date-end')
  const exportButton = page.getByTestId('dashboard-csv-export')
  await expect(page.locator('[data-testid^="derived-scorecard-"]')).toHaveCount(0)
  await expect(dateFilter).toBeVisible()
  await startDate.fill('2026-10-01')
  await endDate.fill('2026-10-31')
  await expect(startDate).toHaveValue('2026-10-01')
  await expect(endDate).toHaveValue('2026-10-31')

  await expect(exportButton).toBeEnabled()
  const [kpiDownload] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  expect(kpiDownload.suggestedFilename()).toBe('metricdeck-Northstar-收入与成本目标-2026-10-01_2026-10-31.csv')
  const kpiCsv = (await readFile(await kpiDownload.path())).toString('utf8')
  expect(kpiCsv.startsWith('\uFEFF日期,指标,指标值,单位\r\n')).toBe(true)
  const kpiRows = kpiCsv.slice(1).split('\r\n').slice(1)
  expect(kpiRows).toHaveLength(7)
  expect([...kpiRows].sort()).toEqual([
    '2026-10-01,季度订单,0,单',
    '2026-10-01,季度收入,0,$',
    '2026-10-01,季度访客,0,人',
    '2026-10-12,平均订单金额,86,$ / 单',
    '2026-10-31,季度订单,3050,单',
    '2026-10-31,季度收入,280000,$',
    '2026-10-31,季度访客,33333,人'
  ].sort())
  expect(kpiRows).toEqual([
    '2026-10-01,季度订单,0,单',
    '2026-10-01,季度访客,0,人',
    '2026-10-01,季度收入,0,$',
    '2026-10-12,平均订单金额,86,$ / 单',
    '2026-10-31,季度订单,3050,单',
    '2026-10-31,季度访客,33333,人',
    '2026-10-31,季度收入,280000,$'
  ])

  const sortControl = page.getByTestId('dashboard-csv-sort')
  await sortControl.selectOption('date-desc')
  const [descendingDownload] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  const descendingRows = (await readFile(await descendingDownload.path())).toString('utf8').slice(1).split('\r\n').slice(1)
  expect(descendingRows).toEqual([
    '2026-10-31,季度订单,3050,单',
    '2026-10-31,季度访客,33333,人',
    '2026-10-31,季度收入,280000,$',
    '2026-10-12,平均订单金额,86,$ / 单',
    '2026-10-01,季度订单,0,单',
    '2026-10-01,季度访客,0,人',
    '2026-10-01,季度收入,0,$'
  ])
  await sortControl.selectOption('date-asc')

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

  const scorecard = page.getByTestId('derived-scorecard-derived-revenue-per-order')
  await expect(scorecard).toBeVisible()
  await expect(scorecard.locator('.derived-metric-value')).toContainText('91.80')
  const revenueValue = page.locator('[data-testid="kpi-ticker-card"][data-metric-id="metric-revenue"]').getByTestId('kpi-display-value')
  const ordersValue = page.locator('[data-testid="kpi-ticker-card"][data-metric-id="metric-orders"]').getByTestId('kpi-display-value')
  await expect(revenueValue).toHaveText('280,000')
  await expect(ordersValue).toHaveText('3,050')

  await expect(exportButton).toBeEnabled()
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  expect(download.suggestedFilename()).toBe('metricdeck-Northstar-收入与成本目标-2026-10-01_2026-10-31.csv')

  const csv = (await readFile(await download.path())).toString('utf8')
  expect(csv.startsWith('\uFEFF日期,指标,指标值,单位\r\n')).toBe(true)
  expect(csv).toContain('2026-10-31,季度收入,280000,$')
  expect(csv).toContain('2026-10-31,季度订单,3050,单')
  expect(csv).toMatch(/2026-10-31,"Revenue, ""per order""",91\.8\d*,\$/)

  const rows = csv.slice(1).split('\r\n').slice(1)
  expect(rows).toHaveLength(9)
  const derivedRows = rows.filter(row => row.includes('"Revenue, ""per order"""'))
  expect(derivedRows).toHaveLength(2)
  expect(derivedRows).toContain('2026-10-01,"Revenue, ""per order""",,$')
  expect(derivedRows.find(row => row.startsWith('2026-10-31,'))).toMatch(/2026-10-31,"Revenue, ""per order""",91\.8\d*,\$/)
  expect([...rows.filter(row => !derivedRows.includes(row))].sort()).toEqual([
    '2026-10-01,季度订单,0,单',
    '2026-10-01,季度收入,0,$',
    '2026-10-01,季度访客,0,人',
    '2026-10-12,平均订单金额,86,$ / 单',
    '2026-10-31,季度订单,3050,单',
    '2026-10-31,季度收入,280000,$',
    '2026-10-31,季度访客,33333,人'
  ].sort())
  expect(rows.slice(0, 8)).toEqual([
    '2026-10-01,季度订单,0,单',
    '2026-10-01,季度访客,0,人',
    '2026-10-01,季度收入,0,$',
    '2026-10-01,"Revenue, ""per order""",,$',
    '2026-10-12,平均订单金额,86,$ / 单',
    '2026-10-31,季度订单,3050,单',
    '2026-10-31,季度访客,33333,人',
    '2026-10-31,季度收入,280000,$'
  ])
  expect(rows[8]).toMatch(/2026-10-31,"Revenue, ""per order""",91\.8\d*,\$/)

  await page.getByTestId('derived-date-start').fill('2026-12-11')
  await page.getByTestId('derived-date-end').fill('2026-12-15')
  await expect(exportButton).toBeDisabled()
  await expect(exportButton).toHaveAttribute('title', '当前日期范围内没有可导出的有日期观测')
  const emptyExportStatus = page.getByTestId('dashboard-csv-export-empty')
  await expect(emptyExportStatus).toBeVisible()
  await expect(emptyExportStatus).toHaveAttribute('role', 'status')
  await expect(emptyExportStatus).toContainText('当前日期范围内没有可导出的有日期观测')
  await expect(exportButton).toHaveAttribute('aria-describedby', 'dashboard-csv-export-empty')
  await expect(revenueValue).toHaveText('—')
  await expect(ordersValue).toHaveText('—')
  await Promise.all([
    expect(page.waitForEvent('download', { timeout: 500 })).rejects.toThrow(errors.TimeoutError),
    exportButton.evaluate(button => (button as HTMLButtonElement).click())
  ])

  const clearFilter = page.getByTestId('derived-date-clear')
  await clearFilter.click()
  await expect(page.getByTestId('derived-date-start')).toHaveValue('')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('')
  await expect(clearFilter).toBeDisabled()
  await expect(exportButton).toBeEnabled()
  await expect(exportButton).toHaveAttribute('title', '导出当前日期范围内的 KPI 与派生指标观测')
  await expect(emptyExportStatus).toHaveCount(0)
  await expect(exportButton).not.toHaveAttribute('aria-describedby')
  await expect(revenueValue).toHaveText('720,000')
  await expect(ordersValue).toHaveText('8,000')
  await expect(scorecard.locator('.derived-metric-value')).toContainText('90.00')
  expect(browserErrors).toEqual([])
})

test('dashboard-csv-export restores a shared filtered view before its first export', async ({ page, browser }) => {
  test.setTimeout(90_000)
  const browserErrors = monitorBrowserErrors(page)
  await page.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'))
  await page.goto('/', { waitUntil: 'domcontentloaded' })
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('derived-date-start').fill('2026-10-01')
  await page.getByTestId('derived-date-end').fill('2026-10-31')

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByTestId('dashboard-copy-view-link').click()
  await expect(page.getByTestId('dashboard-copy-view-status')).toHaveText('视图链接已复制。')
  const sharedUrl = await page.evaluate(() => navigator.clipboard.readText())
  const sharedView = new URL(sharedUrl)
  expect(sharedView.searchParams.get('scenario')).toBe('revenue-example')
  expect(sharedView.searchParams.get('startDate')).toBe('2026-10-01')
  expect(sharedView.searchParams.get('endDate')).toBe('2026-10-31')

  const recipientContext = await browser.newContext()
  try {
    const recipient = await recipientContext.newPage()
    const recipientErrors = monitorBrowserErrors(recipient)
    await recipient.clock.setFixedTime(new Date('2026-12-10T12:00:00Z'))
    await recipient.goto(sharedUrl, { waitUntil: 'domcontentloaded' })

    const startDate = recipient.getByTestId('derived-date-start')
    const endDate = recipient.getByTestId('derived-date-end')
    const exportButton = recipient.getByTestId('dashboard-csv-export')
    await expect(startDate).toHaveValue('2026-10-01')
    await expect(endDate).toHaveValue('2026-10-31')
    await expect(exportButton).toBeEnabled()

    const [download] = await Promise.all([recipient.waitForEvent('download'), exportButton.click()])
    expect(download.suggestedFilename()).toBe('metricdeck-Northstar-收入与成本目标-2026-10-01_2026-10-31.csv')
    const csv = (await readFile(await download.path())).toString('utf8')
    expect(csv.startsWith('\uFEFF日期,指标,指标值,单位\r\n')).toBe(true)
    expect(csv.slice(1).split('\r\n').slice(1)).toEqual([
      '2026-10-01,季度订单,0,单',
      '2026-10-01,季度访客,0,人',
      '2026-10-01,季度收入,0,$',
      '2026-10-12,平均订单金额,86,$ / 单',
      '2026-10-31,季度订单,3050,单',
      '2026-10-31,季度访客,33333,人',
      '2026-10-31,季度收入,280000,$'
    ])
    expect([...browserErrors, ...recipientErrors]).toEqual([])
  } finally {
    await recipientContext.close()
  }
})
