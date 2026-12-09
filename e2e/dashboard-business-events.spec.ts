import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'
import type { DashboardDataset } from '../src/types/dashboard'

test('主看板事件可维护、定位、持久化并离线复盘', async ({ page, context }, testInfo) => {
  test.setTimeout(90_000)
  const pageErrors: string[] = []
  context.on('page', openedPage => openedPage.on('pageerror', error => pageErrors.push(error.message)))
  page.on('pageerror', error => pageErrors.push(error.message))

  await page.goto('/')
  const kpis = page.getByTestId('kpi-ticker-card').getByTestId('kpi-display-value')
  const trend = page.getByTestId('spark-trend-chart')
  const trendData = async () => ({
    paths: await trend.locator('[data-testid="trend-primary-path"], [data-testid="trend-secondary-path"]').evaluateAll(paths =>
      paths.map(path => path.getAttribute('d'))
    ),
    points: await trend.locator('.point-primary, .point-secondary').evaluateAll(points =>
      points.map(point => [point.getAttribute('cx'), point.getAttribute('cy')])
    )
  })

  await page.getByTestId('open-studio-btn').click()
  const jsonEditor = page.getByTestId('json-editor-textarea')
  const dataset = JSON.parse(await jsonEditor.inputValue()) as DashboardDataset
  const dates = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']
  expect(dataset.trend.points).toHaveLength(dates.length)
  dataset.trend.points = dataset.trend.points.map((point, index) => ({ ...point, timestamp: dates[index]! }))
  await jsonEditor.fill(JSON.stringify(dataset, null, 2))
  await page.getByTestId('apply-json-btn').click()

  const kpiValuesBefore = await kpis.allTextContents()
  const trendBefore = await trendData()
  expect(trendBefore.paths).toHaveLength(2)
  expect(trendBefore.points).toHaveLength(dates.length * 2)

  await page.getByTestId('business-events-open').click()
  const dialog = page.getByTestId('business-event-dialog')
  const editor = dialog.getByTestId('business-event-editor')
  await editor.getByTestId('event-add').click()
  await editor.getByTestId('event-title').fill('年末促销')
  await editor.getByTestId('event-start').fill('2026-12-03')
  await editor.getByTestId('event-end').fill('2026-12-05')
  await editor.getByTestId('event-color').fill('#ef4444')
  await editor.getByTestId('event-description').fill('年末优惠活动上线，记录复盘结论。')
  await editor.getByTestId('event-save').click()
  const promotion = editor.getByTestId('business-event-item').filter({ hasText: '年末促销' })
  const promotionMarker = trend.locator('.business-event-marker[data-start-date="2026-12-03"]')
  await expect(promotion).toContainText('2026-12-03 至 2026-12-05')
  await expect(promotionMarker).toHaveAttribute('data-end-date', '2026-12-05')
  await expect(promotionMarker).toHaveAttribute('data-event-kind', 'range')
  await page.getByRole('button', { name: '关闭业务事件' }).click()
  await promotionMarker.locator('[data-testid="business-event-range"]').hover()
  await expect(trend.getByTestId('trend-tooltip')).toContainText('2026-12-04 时段')

  await page.getByTestId('business-events-open').click()
  await editor.getByTestId('event-add').click()
  await editor.getByTestId('event-title').fill('版本发布')
  await editor.getByTestId('event-start').fill('2026-12-07')
  await editor.getByTestId('event-end').fill('2026-12-07')
  await editor.getByTestId('event-color').fill('#2563eb')
  await editor.getByTestId('event-description').fill('新版本上线。')
  await editor.getByTestId('event-save').click()
  const release = editor.getByTestId('business-event-item').filter({ hasText: '版本发布' })
  const releaseMarker = trend.locator('.business-event-marker[data-start-date="2026-12-07"]')
  await expect(releaseMarker).toHaveAttribute('data-event-kind', 'day')

  await promotion.getByRole('button', { name: '编辑' }).click()
  await editor.getByTestId('event-description').fill('复盘确认：活动期间成交额上涨。')
  await editor.getByTestId('event-save').click()
  await expect(promotion).toContainText('复盘确认：活动期间成交额上涨。')
  await page.getByRole('button', { name: '关闭业务事件' }).click()
  await promotionMarker.locator('[data-testid="business-event-range"]').click({ position: { x: 4, y: 90 } })
  await expect(dialog.getByTestId('business-event-details')).toContainText('复盘确认：活动期间成交额上涨。')
  await page.getByRole('button', { name: '关闭事件说明' }).click()

  await page.getByTestId('business-events-open').click()
  await editor.getByTestId('event-hidden').check()
  await expect(promotionMarker).toBeHidden()
  await editor.getByTestId('event-hidden').uncheck()
  await expect(promotionMarker).toBeVisible()
  await expect(kpis.allTextContents()).resolves.toEqual(kpiValuesBefore)
  expect(await trendData()).toEqual(trendBefore)

  await release.getByRole('button', { name: '定位日期' }).click()
  await expect(page.getByTestId('business-events-open')).toContainText('已定位')
  await expect(kpis.allTextContents()).resolves.toEqual(kpiValuesBefore)
  await page.getByTestId('business-events-open').click()
  await expect(dialog.locator('.business-event-location')).toContainText('版本发布')
  await dialog.getByRole('button', { name: '显示全部日期' }).click()
  expect(await trendData()).toEqual(trendBefore)

  await release.getByRole('button', { name: '删除' }).click()
  await expect(release).toHaveCount(0)
  await expect(trend.locator('.business-event-marker[data-start-date="2026-12-07"]')).toHaveCount(0)
  await expect(kpis.allTextContents()).resolves.toEqual(kpiValuesBefore)
  await page.getByRole('button', { name: '关闭业务事件' }).click()

  await page.reload()
  await expect(kpis).toHaveText(kpiValuesBefore)
  expect(await trendData()).toEqual(trendBefore)
  await page.getByTestId('business-events-open').click()
  const restoredEditor = page.getByTestId('business-event-dialog').getByTestId('business-event-editor')
  const restoredPromotion = restoredEditor.getByTestId('business-event-item').filter({ hasText: '年末促销' })
  await expect(restoredPromotion).toContainText('复盘确认：活动期间成交额上涨。')
  await expect(restoredEditor.getByTestId('business-event-item')).toHaveCount(1)
  await restoredEditor.getByTestId('event-hidden').check()
  await page.getByRole('button', { name: '关闭业务事件' }).click()

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('open-studio-btn').click().then(() => page.getByTestId('export-html-btn').click())
  ])
  const htmlPath = testInfo.outputPath('主看板业务事件.html')
  await download.saveAs(htmlPath)

  await context.setOffline(true)
  const offline = await context.newPage()
  await offline.goto(pathToFileURL(htmlPath).href)
  const offlineMarker = offline.locator('.business-event-marker[data-start-date="2026-12-03"]')
  await expect(offlineMarker).toBeHidden()
  await offline.getByRole('button', { name: '显示图中事件' }).click()
  await expect(offlineMarker).toBeVisible()
  const offlineDetail = offline.locator('details.business-event-item').filter({ hasText: '年末促销' })
  await offlineDetail.locator('summary').click()
  await expect(offlineDetail.locator('.business-event-description')).toHaveText('复盘确认：活动期间成交额上涨。')
  await offlineDetail.getByRole('button', { name: '定位到图中日期' }).click()
  await expect(offlineMarker).toBeFocused()
  await expect(offline.locator('body')).not.toHaveClass(/business-events-hidden/)
  expect(await offline.locator('script[src], link[rel="stylesheet"], img[src^="http"]').count()).toBe(0)
  expect(pageErrors).toEqual([])
})
