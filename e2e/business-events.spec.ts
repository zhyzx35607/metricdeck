import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test, type Locator } from '@playwright/test'

test('标注促销与发布事件，刷新后保留并离线导出', async ({ page, context }, testInfo) => {
  test.setTimeout(90_000)
  const pageErrors: string[] = []
  context.on('page', openedPage => openedPage.on('pageerror', error => pageErrors.push(error.message)))
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(
    resolve(process.cwd(), 'public/examples/business-events-sales.csv')
  )
  await page.getByTestId('csv-date-column').selectOption('日期')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('csv-measure-订单数').check()
  await page.getByTestId('csv-aggregation').selectOption('sum')
  await page.getByTestId('csv-moving-average-window').selectOption('7')

  const salesChart = page.getByTestId('scorecard-chart').filter({ hasText: '销售额' })
  const ordersChart = page.getByTestId('scorecard-chart').filter({ hasText: '订单数' })
  await expect(salesChart.locator('.chart-dot')).toHaveCount(10)
  await expect(ordersChart.locator('.chart-dot')).toHaveCount(10)

  const trendValues = async (chart: Locator) => ({
    points: await chart.locator('.chart-dot').evaluateAll(dots => dots.map(dot => ({
      tooltip: dot.querySelector('title')?.textContent,
      x: Number(dot.getAttribute('cx')),
      y: Number(dot.getAttribute('cy'))
    }))),
    paths: await chart.locator('.chart-series, .moving-average-series').evaluateAll(paths =>
      paths.map(path => path.getAttribute('d'))
    )
  })
  const salesTrendBefore = await trendValues(salesChart)
  const ordersTrendBefore = await trendValues(ordersChart)
  const salesKpiBefore = await page.getByTestId('csv-kpi-销售额').locator('.metric-value').innerText()
  const ordersKpiBefore = await page.getByTestId('csv-kpi-订单数').locator('.metric-value').innerText()
  expect(salesKpiBefore).toBe('15,700')
  expect(ordersKpiBefore).toBe('157')
  expect(salesTrendBefore.points[0]?.tooltip).toContain('2026-12-01 · 原值：1,000 · 7 日移动平均：1,000')
  expect(salesTrendBefore.paths).toHaveLength(2)

  await page.getByTestId('monthly-target-metric').selectOption('销售额')
  await page.getByTestId('monthly-target-month').fill('2026-12')
  await page.getByTestId('monthly-target-value').fill('20000')
  await page.getByTestId('monthly-target-save').click()
  await expect(page.getByTestId('monthly-target-actual')).toHaveText('15,700')
  await expect(page.getByTestId('monthly-target-completion')).toHaveText('78.5%')

  const editor = page.getByTestId('business-event-editor')
  await editor.getByTestId('event-add').click()
  await editor.getByTestId('event-title').fill('三天促销')
  await editor.getByTestId('event-start').fill('2026-12-03')
  await editor.getByTestId('event-end').fill('2026-12-05')
  await editor.getByTestId('event-color').fill('#ef4444')
  await editor.getByTestId('event-description').fill('年末优惠活动上线，销售额明显增长。')
  await editor.locator('.event-metrics label').filter({ hasText: '销售额' }).locator('input').check()
  await editor.getByTestId('event-save').click()

  const promotion = editor.getByTestId('business-event-item').filter({ hasText: '三天促销' })
  await expect(promotion).toContainText('2026-12-03 至 2026-12-05')
  await expect(promotion).toContainText('销售额')
  const promotionMarker = salesChart.locator('.business-event-marker[data-start-date="2026-12-03"]')
  await expect(promotionMarker).toHaveAttribute('data-end-date', '2026-12-05')
  await expect(promotionMarker).toHaveAttribute('data-event-kind', 'range')
  const promotionRange = promotionMarker.getByTestId('business-event-range')
  const rangeStart = (salesTrendBefore.points[1]!.x + salesTrendBefore.points[2]!.x) / 2
  const rangeEnd = (salesTrendBefore.points[4]!.x + salesTrendBefore.points[5]!.x) / 2
  expect(Number(await promotionRange.getAttribute('x'))).toBeCloseTo(rangeStart, 5)
  expect(Number(await promotionRange.getAttribute('width'))).toBeCloseTo(rangeEnd - rangeStart, 5)
  await expect(promotionRange).toHaveAttribute('fill', '#ef4444')
  await expect(ordersChart.locator('.business-event-marker[data-start-date="2026-12-03"]')).toHaveCount(0)

  await editor.getByTestId('event-add').click()
  await editor.getByTestId('event-title').fill('版本发布')
  await editor.getByTestId('event-start').fill('2026-12-08')
  await editor.getByTestId('event-end').fill('2026-12-08')
  await editor.getByTestId('event-color').fill('#2563eb')
  await editor.getByTestId('event-description').fill('经营看板发布新版本。')
  await editor.locator('.event-metrics label').filter({ hasText: '订单数' }).locator('input').check()
  await editor.getByTestId('event-save').click()

  const release = editor.getByTestId('business-event-item').filter({ hasText: '版本发布' })
  await expect(release).toContainText('2026-12-08')
  const releaseMarker = ordersChart.locator('.business-event-marker[data-start-date="2026-12-08"]')
  await expect(releaseMarker).toHaveAttribute('data-end-date', '2026-12-08')
  await expect(releaseMarker).toHaveAttribute('data-event-kind', 'day')
  const releaseLine = releaseMarker.getByTestId('business-event-day')
  expect(Number(await releaseLine.getAttribute('x1'))).toBeCloseTo(ordersTrendBefore.points[7]!.x, 5)
  await expect(releaseLine).toHaveAttribute('stroke', '#2563eb')
  await expect(salesChart.locator('.business-event-marker[data-start-date="2026-12-08"]')).toHaveCount(0)

  await promotionRange.click({ position: { x: 4, y: 90 } })
  await expect(page.getByTestId('business-event-details')).toContainText('年末优惠活动上线，销售额明显增长。')
  await page.getByRole('button', { name: '关闭事件说明' }).click()
  await editor.getByTestId('event-hidden').check()
  await expect(promotionMarker).toBeHidden()
  await editor.getByTestId('event-hidden').uncheck()
  await expect(promotionMarker).toBeVisible()
  await release.getByRole('button', { name: '定位日期' }).click()
  await expect(page.locator('.event-location')).toContainText('已定位 版本发布 · 2026-12-08')
  await expect(ordersChart.locator('.chart-dot')).toHaveCount(3)
  await expect(page.getByTestId('csv-kpi-销售额').locator('.metric-value')).toHaveText(salesKpiBefore)
  await expect(page.getByTestId('monthly-target-completion')).toHaveText('78.5%')
  await page.getByRole('button', { name: '显示完整趋势' }).click()
  await expect(ordersChart.locator('.chart-dot')).toHaveCount(10)

  await expect.poll(() => page.getByTestId('csv-kpi-销售额').locator('.metric-value').innerText()).toBe(salesKpiBefore)
  await expect.poll(() => page.getByTestId('csv-kpi-订单数').locator('.metric-value').innerText()).toBe(ordersKpiBefore)
  expect(await trendValues(salesChart)).toEqual(salesTrendBefore)
  expect(await trendValues(ordersChart)).toEqual(ordersTrendBefore)
  await expect(page.getByTestId('monthly-target-actual')).toHaveText('15,700')
  await expect(page.getByTestId('monthly-target-completion')).toHaveText('78.5%')

  await page.getByTestId('csv-moving-average-window').selectOption('0')
  await expect(promotionMarker).toBeVisible()
  await expect(releaseMarker).toBeVisible()
  const rawOrdersTrend = await trendValues(ordersChart)
  expect(Number(await releaseMarker.getByTestId('business-event-day').getAttribute('x1'))).toBeCloseTo(rawOrdersTrend.points[7]!.x, 5)
  await page.getByTestId('csv-moving-average-window').selectOption('7')
  expect(await trendValues(salesChart)).toEqual(salesTrendBefore)

  await page.getByTestId('dashboard-view-open').click()
  await page.getByTestId('dashboard-view-name').fill('业务事件复盘')
  await page.getByTestId('dashboard-view-save').click()
  await expect(page.locator('[data-testid^="dashboard-view-item-"]').filter({ hasText: '业务事件复盘' })).toBeVisible()

  await page.reload()
  await page.getByTestId('csv-scorecards-open').click()
  await expect(page.getByTestId('csv-file-name')).toContainText('business-events-sales.csv')
  await page.getByTestId('dashboard-view-open').click()
  await page.locator('[data-testid^="dashboard-view-item-"]').filter({ hasText: '业务事件复盘' }).locator('.saved-view-select').click()
  const restoredEditor = page.getByTestId('business-event-editor')
  const restoredPromotion = restoredEditor.getByTestId('business-event-item').filter({ hasText: '三天促销' })
  const restoredRelease = restoredEditor.getByTestId('business-event-item').filter({ hasText: '版本发布' })
  await expect(restoredPromotion).toContainText('2026-12-03 至 2026-12-05')
  await expect(restoredRelease).toContainText('2026-12-08')
  await expect(page.locator('[data-testid^="view-card-chart-"] .business-event-marker')).toHaveCount(2)

  await restoredPromotion.getByRole('button', { name: '编辑' }).click()
  await restoredEditor.getByTestId('event-description').fill('年末优惠活动已结束，记录复盘结论。')
  await restoredEditor.getByTestId('event-save').click()
  await expect(restoredPromotion).toContainText('年末优惠活动已结束，记录复盘结论。')

  await page.reload()
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('dashboard-view-open').click()
  await page.locator('[data-testid^="dashboard-view-item-"]').filter({ hasText: '业务事件复盘' }).locator('.saved-view-select').click()
  const persistedPromotion = page.getByTestId('business-event-editor').getByTestId('business-event-item').filter({ hasText: '三天促销' })
  await expect(persistedPromotion).toContainText('年末优惠活动已结束，记录复盘结论。')

  const [viewDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('dashboard-view-html-export').click()
  ])
  const viewHtmlPath = testInfo.outputPath('business-events-dashboard.html')
  await viewDownload.saveAs(viewHtmlPath)

  await page.getByTestId('dashboard-view-open').click()
  expect(await trendValues(salesChart)).toEqual(salesTrendBefore)
  expect(await trendValues(ordersChart)).toEqual(ordersTrendBefore)
  await expect(page.getByTestId('monthly-target-completion')).toHaveText('78.5%')
  const csvEditor = page.getByTestId('csv-dashboard').getByTestId('business-event-editor')
  const csvRelease = csvEditor.getByTestId('business-event-item').filter({ hasText: '版本发布' })
  await csvEditor.getByTestId('event-hidden').check()
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('csv-export-html').click()
  ])
  const csvHtmlPath = testInfo.outputPath('business-events-scorecards.html')
  await csvDownload.saveAs(csvHtmlPath)
  await csvEditor.getByTestId('event-hidden').uncheck()
  await csvRelease.getByRole('button', { name: '删除' }).click()
  await expect(csvRelease).toHaveCount(0)
  await expect(ordersChart.locator('.business-event-marker')).toHaveCount(0)
  await csvEditor.getByTestId('event-hidden').check()
  await page.reload()
  const scorecardsOpen = page.getByTestId('csv-scorecards-open')
  await scorecardsOpen.evaluate(element => {
    const rect = element.getBoundingClientRect()
    const style = getComputedStyle(element)
    console.log('reload button state', JSON.stringify({
      rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
      display: style.display,
      visibility: style.visibility,
      opacity: style.opacity,
      disabled: (element as HTMLButtonElement).disabled,
      animations: element.getAnimations().map(animation => animation.playState),
      hit: document.elementsFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2).slice(0, 5).map(node => `${node.tagName}.${(node as HTMLElement).className}`)
    }))
  })
  await scorecardsOpen.click({ timeout: 5000 })
  await page.getByTestId('dashboard-view-open').click()
  await page.locator('[data-testid^="dashboard-view-item-"]').filter({ hasText: '业务事件复盘' }).locator('.saved-view-select').click()
  await expect(page.getByTestId('business-event-editor').getByTestId('event-hidden')).toBeChecked()
  await expect(page.getByTestId('business-event-editor').getByTestId('business-event-item')).toHaveCount(1)
  await expect(page.locator('[data-testid^="view-card-chart-"] .business-event-marker')).toBeHidden()

  await context.setOffline(true)
  for (const report of [{ path: viewHtmlPath, hidden: false }, { path: csvHtmlPath, hidden: true }]) {
    const offlineReport = await context.newPage()
    await offlineReport.goto(pathToFileURL(report.path).href)
    const offlinePromotion = offlineReport.locator('.business-event-marker[data-start-date="2026-12-03"]')
    await expect(offlinePromotion).toHaveAttribute('data-end-date', '2026-12-05')
    if (report.hidden) {
      await expect(offlinePromotion).toBeHidden()
      await offlineReport.getByRole('button', { name: '显示图中事件' }).click()
    }
    await expect(offlinePromotion).toBeVisible()
    await expect(offlineReport.locator('.business-event-marker[data-start-date="2026-12-08"]')).toBeVisible()
    await offlinePromotion.locator('.business-event-range').click({ position: { x: 4, y: 8 } })
    const offlineDetail = offlineReport.locator('details.business-event-item').filter({ hasText: '三天促销' })
    await expect(offlineDetail).toHaveAttribute('open', '')
    await expect(offlineDetail.locator('.business-event-description')).toHaveText('年末优惠活动已结束，记录复盘结论。')
    await expect(offlineDetail).toContainText('2026-12-03 至 2026-12-05')
    await expect(offlineReport.locator('.metric, .kpi').filter({ has: offlineReport.getByRole('heading', { name: '销售额', exact: true }) }).locator('.value')).toHaveText('15,700')
    await expect(offlineReport.locator('.metric, .kpi').filter({ has: offlineReport.getByRole('heading', { name: '订单数', exact: true }) }).locator('.value')).toHaveText('157')
    await expect(offlineReport.locator('.goal-card')).toContainText('78.5%')
    if (report.hidden) {
      const offlineSales = offlineReport.locator('.metric').filter({ hasText: '销售额' })
      expect(await offlineSales.locator('.dot title').allTextContents()).toEqual(salesTrendBefore.points.map(point => point.tooltip))
      await expect(offlineSales.locator('.moving-average-series')).toHaveCount(1)
    }
    expect(await offlineReport.locator('script[src],link[rel="stylesheet"],img[src^="http"]').count()).toBe(0)
    await offlineReport.close()
  }
  await context.setOffline(false)

  const savedViewEditor = page.getByTestId('business-event-editor')
  await savedViewEditor.getByTestId('event-hidden').uncheck()
  const savedPromotion = savedViewEditor.getByTestId('business-event-item').filter({ hasText: '三天促销' })
  await expect(page.locator('[data-testid^="view-card-chart-"] .business-event-marker')).toHaveCount(1)
  await savedPromotion.getByRole('button', { name: '删除' }).click()
  await expect(savedPromotion).toHaveCount(0)
  await expect(page.locator('[data-testid^="view-card-chart-"] .business-event-marker')).toHaveCount(0)
  expect(pageErrors).toEqual([])
})
