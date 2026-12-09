import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import type { DashboardDataset } from '../src/types/dashboard'
import type { DashboardShareSnapshot } from '../src/features/dashboard-share-snapshot/snapshot'

test('发布包含收入指标与业务事件的只读分享快照', async ({ page, browser }, testInfo) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()

  // 用工作台保存收入样例及明确的趋势日期，避免只验证预置静态标签。
  await page.getByTestId('open-studio-btn').click()
  const editor = page.getByTestId('json-editor-textarea')
  const dataset = JSON.parse(await editor.inputValue()) as DashboardDataset
  const dates = Array.from({ length: 8 }, (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`)
  dataset.updatedAt = '2026-12-08T21:00:00Z'
  dataset.trend.points = dataset.trend.points.map((point, index) => ({ ...point, timestamp: dates[index]! }))
  await editor.fill(JSON.stringify(dataset, null, 2))
  await page.getByTestId('apply-json-btn').click()
  await expect.poll(() => page.evaluate(() => {
    const saved = localStorage.getItem('metricdeck.business-event-dashboard.v1')
    return saved ? (JSON.parse(saved) as DashboardDataset).trend.points[0]?.timestamp : undefined
  })).toBe('2026-12-01')

  await page.getByTestId('business-events-open').click()
  const eventEditor = page.getByTestId('business-event-dialog').getByTestId('business-event-editor')
  await eventEditor.getByTestId('event-add').click()
  await eventEditor.getByTestId('event-title').fill('年末促销')
  await eventEditor.getByTestId('event-start').fill('2026-12-03')
  await eventEditor.getByTestId('event-end').fill('2026-12-05')
  await eventEditor.getByTestId('event-description').fill('促销上线，复盘收入变化。')
  await eventEditor.getByTestId('event-save').click()
  await eventEditor.getByTestId('event-add').click()
  await eventEditor.getByTestId('event-title').fill('季度结账')
  await eventEditor.getByTestId('event-start').fill('2026-12-07')
  await eventEditor.getByTestId('event-end').fill('2026-12-08')
  await eventEditor.getByTestId('event-description').fill('财务完成季度结账。')
  await eventEditor.getByTestId('event-save').click()
  await eventEditor.getByTestId('business-event-item').filter({ hasText: '年末促销' }).getByRole('button', { name: '定位日期' }).click()
  await expect(page.getByTestId('business-events-open')).toContainText('已定位')

  await page.getByTestId('dashboard-snapshot-create').click()
  const linkInput = page.getByTestId('dashboard-snapshot-link')
  await expect(linkInput).toBeVisible()
  const shareUrl = await linkInput.inputValue()
  expect(shareUrl).toContain('#dashboard-share=')
  const encodedSnapshot = new URL(shareUrl).hash.slice('#dashboard-share='.length)
  const published = JSON.parse(decodeURIComponent(encodedSnapshot)) as DashboardShareSnapshot
  expect(published.filters.selectedMetricIds).toEqual(expect.arrayContaining(['metric-revenue', 'metric-orders']))
  expect(published.filters.focusedBusinessEventId).toBe(published.dataset.businessEvents?.events.find(event => event.title === '年末促销')?.id)
  expect(published.dataset.businessEvents?.events.map(event => event.title).sort()).toEqual(['年末促销', '季度结账'])
  expect(published.layout.some(card => card.kind === 'trend')).toBe(true)

  // 接收者用全新浏览器上下文打开链接，确保只读页不依赖发布者的本地数据。
  const recipientContext = await browser.newContext()
  try {
    const recipient = await recipientContext.newPage()
    await recipient.addInitScript(() => {
      Object.defineProperty(window, 'print', {
        configurable: true,
        value: () => { (window as Window & { __printCalls?: number }).__printCalls = ((window as Window & { __printCalls?: number }).__printCalls ?? 0) + 1 }
      })
    })
    await recipient.goto(shareUrl)

    const snapshot = recipient.getByTestId('dashboard-share-view')
    await expect(snapshot).toBeVisible()
    await expect(snapshot).toContainText('Northstar 收入与成本目标')
    await expect(recipient.getByTestId('dashboard-share-date-range')).toContainText('2026-12-02 至 2026-12-06')
    await expect(recipient.getByTestId('dashboard-share-generated-at')).not.toBeEmpty()
    await expect(recipient.locator('.snapshot-meta')).toContainText('快照生成时间')
    await expect(recipient.getByTestId('dashboard-share-metric-metric-revenue')).toContainText('720,000')
    await expect(recipient.getByTestId('dashboard-share-metric-metric-orders')).toContainText('8,000')
    await expect(recipient.getByTestId('dashboard-share-events')).toContainText('年末促销')
    await expect(recipient.getByTestId('dashboard-share-events')).not.toContainText('季度结账')
    await expect(recipient.getByTestId('dashboard-share-event-marker')).toHaveCount(1)
    await expect(recipient.getByTestId('dashboard-share-card-trend')).toBeVisible()
    await expect(recipient.locator('[data-testid^="dashboard-share-card-"]')).toHaveCount(published.layout.length)
    await expect(recipient.getByTestId('open-studio-btn')).toHaveCount(0)
    await expect(recipient.getByTestId('edit-mode-toggle')).toHaveCount(0)

    const [download] = await Promise.all([
      recipient.waitForEvent('download'),
      recipient.getByTestId('dashboard-share-download-png').click()
    ])
    const pngPath = testInfo.outputPath('收入指标分享快照.png')
    await download.saveAs(pngPath)
    const png = await readFile(pngPath)
    expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    expect(png.byteLength).toBeGreaterThan(1000)

    await recipient.getByTestId('dashboard-share-print').click()
    await expect.poll(() => recipient.evaluate(() => (window as Window & { __printCalls?: number }).__printCalls)).toBe(1)
  } finally {
    await recipientContext.close()
  }
})
