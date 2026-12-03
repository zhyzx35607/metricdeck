import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

test('builds two CSV scorecards and opens the exported HTML snapshot offline', async ({ page, context }, testInfo) => {
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await expect(page.getByTestId('csv-dashboard')).toBeVisible()

  await page.getByTestId('csv-file-input').setInputFiles(
    resolve(process.cwd(), 'public/examples/subscription-metrics.csv')
  )
  await page.getByTestId('csv-date-column').selectOption('date')
  await page.getByTestId('csv-measure-new_subscriptions').check()
  await page.getByTestId('csv-measure-monthly_revenue').check()
  await page.getByTestId('csv-aggregation').selectOption('sum')

  await expect(page.getByTestId('csv-kpi-new_subscriptions')).toBeVisible()
  await expect(page.getByTestId('csv-kpi-monthly_revenue')).toBeVisible()
  await expect(page.locator('[data-testid^="csv-kpi-"]')).toHaveCount(2)

  const period = page.getByTestId('csv-period')
  await period.selectOption('30')
  const previousMonth = await page.getByTestId('previous-period-label').innerText()
  await page.getByTestId('csv-period').selectOption('90')
  await expect(period).toHaveValue('90')
  const previousQuarter = await page.getByTestId('previous-period-label').innerText()
  expect(previousQuarter).not.toBe(previousMonth)
  expect(previousQuarter).toMatch(/previous/i)
  await expect(page.getByTestId('scorecard-chart').first()).toBeVisible()
  await expect(page.locator('.chart-series')).toHaveCount(2)
  const trendPoints = await page.locator('.chart-series').first().getAttribute('points')
  expect(trendPoints?.trim().split(/\s+/).length).toBeGreaterThan(1)
  const exportedKpis = await Promise.all([
    page.getByTestId('csv-kpi-new_subscriptions').locator('.metric-value').innerText(),
    page.getByTestId('csv-kpi-monthly_revenue').locator('.metric-value').innerText()
  ])

  await expect.poll(() => page.evaluate(() => {
    const saved = localStorage.getItem('metricdeck.csv-scorecards.v1')
    return saved ? JSON.parse(saved).period : null
  })).toBe(90)
  await page.reload()
  await page.getByTestId('csv-scorecards-open').click()
  await expect(page.getByTestId('csv-period')).toHaveValue('90')
  await expect(page.locator('[data-testid^="csv-kpi-"]')).toHaveCount(2)
  await expect(page.getByTestId('csv-file-name')).toContainText('subscription-metrics.csv')
  await expect(page.getByTestId('csv-kpi-new_subscriptions').locator('.metric-value')).toHaveText(exportedKpis[0] ?? '')
  await expect(page.getByTestId('csv-kpi-monthly_revenue').locator('.metric-value')).toHaveText(exportedKpis[1] ?? '')
  await expect(page.locator('.chart-series')).toHaveCount(2)

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('csv-export-html').click()
  ])
  const downloadPath = testInfo.outputPath('scorecards.html')
  await download.saveAs(downloadPath)

  const snapshot = await context.newPage()
  await snapshot.goto(pathToFileURL(downloadPath).href)
  for (const kpi of exportedKpis) await expect(snapshot.locator('body')).toContainText(kpi)
  await expect(snapshot.locator('body')).toContainText(previousQuarter)
  await expect(snapshot.locator('svg').first()).toBeVisible()
  const externalAssets = await snapshot.locator('script[src], link[rel="stylesheet"], img[src^="http"]').count()
  expect(externalAssets).toBe(0)
  await snapshot.close()
})
