import { expect, test, type Page } from '@playwright/test'
import type { DashboardDataset } from '../src/types/dashboard'
import type { DashboardShareSnapshot } from '../src/features/dashboard-share-snapshot/snapshot'

function monitorBrowser(page: Page) {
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
  return { consoleErrors, pageErrors, serverErrors }
}

test('真实指标可创建、复制、只读访问并撤销分享链接', async ({ page, browser }) => {
  test.setTimeout(90_000)
  const managerErrors = monitorBrowser(page)
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()

  // 使用收入样例和明确的趋势日期，分享内容来自当前仪表盘数据。
  await page.getByTestId('open-studio-btn').click()
  const editor = page.getByTestId('json-editor-textarea')
  const dataset = JSON.parse(await editor.inputValue()) as DashboardDataset
  const dates = Array.from({ length: 8 }, (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`)
  const revenueMetric = dataset.kpis.find(metric => metric.id === 'metric-revenue')
  const ordersMetric = dataset.kpis.find(metric => metric.id === 'metric-orders')
  expect(revenueMetric?.sparkline).toHaveLength(dates.length)
  expect(ordersMetric?.sparkline).toHaveLength(dates.length)
  dataset.updatedAt = '2026-12-08T21:00:00Z'
  dataset.trend.points = dates.map((timestamp, index) => ({
    timestamp,
    primary: revenueMetric!.sparkline[index]!,
    secondary: ordersMetric!.sparkline[index]!
  }))
  await editor.fill(JSON.stringify(dataset, null, 2))
  await page.getByTestId('apply-json-btn').click()

  await page.getByTestId('business-events-open').click()
  const eventEditor = page.getByTestId('business-event-dialog').getByTestId('business-event-editor')
  await eventEditor.getByTestId('event-add').click()
  await eventEditor.getByTestId('event-title').fill('年末促销')
  await eventEditor.getByTestId('event-start').fill('2026-12-03')
  await eventEditor.getByTestId('event-end').fill('2026-12-05')
  await eventEditor.getByTestId('event-description').fill('促销上线，复盘收入变化。')
  await eventEditor.getByTestId('event-save').click()
  await eventEditor.getByTestId('business-event-item')
    .getByRole('button', { name: '定位日期' }).click()

  await page.getByTestId('dashboard-snapshot-open').click()
  await page.getByTestId('dashboard-snapshot-create').click()
  const linkInput = page.getByTestId('dashboard-snapshot-link')
  await expect(linkInput).toBeVisible()
  const shareUrl = await linkInput.inputValue()
  expect(shareUrl).toContain('#dashboard-share=')
  const shareId = decodeURIComponent(new URL(shareUrl).hash.slice('#dashboard-share='.length))
  expect(shareId).toMatch(/^[a-f0-9-]{36}$/)

  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByTestId('dashboard-snapshot-copy-link').click()
  await expect(
    page.getByTestId('dashboard-snapshot-panel').getByRole('status').filter({ hasText: '分享链接已复制。' })
  ).toHaveText('分享链接已复制。')
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(shareUrl)

  const apiResult = await page.evaluate(async id => {
    const response = await fetch(`/api/dashboard-shares/${encodeURIComponent(id)}`)
    return { status: response.status, body: await response.json() }
  }, shareId)
  expect(apiResult.status).toBe(200)
  const published = (apiResult.body as { snapshot: DashboardShareSnapshot }).snapshot
  expect(published.id).toBe(shareId)
  expect(published.filters.selectedMetricIds).toEqual(dataset.kpis.map(metric => metric.id))
  expect(published.filters.focusedBusinessEventId).toBe(
    published.dataset.businessEvents?.events.find(event => event.title === '年末促销')?.id
  )

  const recipientContext = await browser.newContext()
  try {
    const recipient = await recipientContext.newPage()
    const recipientErrors = monitorBrowser(recipient)
    await recipient.goto(shareUrl)

    const report = recipient.getByTestId('dashboard-share-view')
    await expect(report).toBeVisible()
    await expect(report).toContainText('Northstar 收入与成本目标')
    await expect(recipient.getByTestId('dashboard-share-date-range')).toContainText('2026-12-02 至 2026-12-06')
    const filters = recipient.getByTestId('dashboard-share-filters')
    await expect(filters).toContainText('2026-12-02 至 2026-12-06')
    await expect(filters).toContainText(published.dataset.kpis.map(metric => metric.label).join('、'))
    await expect(filters).toContainText('全部趋势')
    await expect(filters).toContainText('年末促销')
    await expect(recipient.getByTestId('dashboard-share-metric-metric-revenue')).toContainText('720,000')
    await expect(recipient.getByTestId('dashboard-share-metric-metric-orders')).toContainText('8,000')
    await expect(recipient.locator('[data-testid^="dashboard-share-metric-"]')).toHaveCount(published.filters.selectedMetricIds.length)
    await expect(recipient.getByTestId('dashboard-share-events')).toContainText('年末促销')
    await expect(recipient.getByTestId('dashboard-share-event-marker')).toHaveCount(1)
    await expect(recipient.locator('.trend-chart')).toBeVisible()
    await expect(recipient.locator('.trend-chart polyline.primary-line')).toBeVisible()
    await expect(recipient.locator('.report-footer')).toContainText('数据更新时间 2026-12-08T21:00:00Z')
    await expect(recipient.locator('[data-testid^="dashboard-share-card-"]')).toHaveCount(published.layout.length)
    await expect(recipient.getByTestId('open-studio-btn')).toHaveCount(0)
    await expect(recipient.getByTestId('edit-mode-toggle')).toHaveCount(0)

    await page.getByTestId('dashboard-snapshot-revoke').click()
    await expect.poll(() => page.evaluate(async id => {
      const response = await fetch(`/api/dashboard-shares/${encodeURIComponent(id)}`)
      return { status: response.status, body: await response.json() }
    }, shareId)).toEqual({ status: 200, body: { snapshot: null } })

    await recipient.reload()
    await expect(recipient.getByTestId('dashboard-share-unavailable')).toBeVisible()
    expect([...managerErrors.consoleErrors, ...recipientErrors.consoleErrors]).toEqual([])
    expect([...managerErrors.pageErrors, ...recipientErrors.pageErrors]).toEqual([])
    expect([...managerErrors.serverErrors, ...recipientErrors.serverErrors]).toEqual([])
  } finally {
    await recipientContext.close()
  }
})
