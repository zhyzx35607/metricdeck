import { test, expect } from '@playwright/test'
import { writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

test('imports the local sample on the home path and updates a real scorecard chart', async ({ page, baseURL }) => {
  test.setTimeout(60_000)
  const browserErrors: string[] = []
  const externalRequests: string[] = []
  const browserResult = { consoleErrors: 0, pageErrors: 0, http5xx: 0, externalRequests: 0 }
  const applicationOrigin = new URL(baseURL!).origin
  page.on('pageerror', error => {
    browserResult.pageErrors += 1
    browserErrors.push(error.message)
  })
  page.on('console', message => {
    if (message.type() === 'error') {
      browserResult.consoleErrors += 1
      browserErrors.push(message.text())
    }
  })
  page.on('response', response => {
    if (response.status() >= 500) {
      browserResult.http5xx += 1
      browserErrors.push(`HTTP ${response.status()}`)
    }
  })
  page.on('request', request => {
    if (new URL(request.url()).origin !== applicationOrigin) {
      browserResult.externalRequests += 1
      externalRequests.push(request.url())
    }
  })

  await page.goto('/')
  await expect(page.locator('.deck-main-title')).toBeVisible()
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(resolve(process.cwd(), 'public/examples/subscription-metrics.csv'))
  await expect(page.getByTestId('csv-file-name')).toHaveText('subscription-metrics.csv · 210 行')
  await page.getByTestId('csv-date-column').selectOption('date')
  await page.getByTestId('csv-measure-monthly_revenue').check()

  const period = page.getByTestId('csv-period')
  const scorecard = page.getByTestId('csv-kpi-monthly_revenue').locator('.metric-value')
  const chart = page.getByTestId('scorecard-chart')
  await expect(period).toHaveValue('30')
  await expect(scorecard).toHaveText('28,393')
  await expect(chart.locator('svg[role="img"]')).toBeVisible()
  await expect(chart.locator('.chart-dot')).toHaveCount(30)
  const defaultPath = await chart.locator('path.chart-series').getAttribute('d')
  expect(defaultPath?.match(/[ML][\d.]+,[\d.]+/g)).toHaveLength(30)
  const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  if (artifactDirectory) {
    await page.screenshot({ path: resolve(artifactDirectory, 'first-dashboard-default-30-days.png'), fullPage: true })
  }

  await period.selectOption('7')
  await expect(scorecard).toHaveText('6,794.4')
  await expect(chart.locator('.chart-dot')).toHaveCount(7)
  const filteredPath = await chart.locator('path.chart-series').getAttribute('d')
  expect(filteredPath).not.toBe(defaultPath)
  const points = await chart.locator('.chart-dot').evaluateAll(elements => elements.map(element => ({
    date: element.getAttribute('data-date'),
    value: Number(element.getAttribute('data-original-value'))
  })))
  expect(points[0]?.date).toBe('2025-07-23')
  expect(points.at(-1)?.date).toBe('2025-07-29')
  expect(points.reduce((total, point) => total + point.value, 0)).toBeCloseTo(6794.4, 6)
  if (artifactDirectory) {
    await page.screenshot({ path: resolve(artifactDirectory, 'first-dashboard-filtered-7-days.png'), fullPage: true })
    await writeFile(resolve(artifactDirectory, 'first-dashboard-browser-result.json'), `${JSON.stringify(browserResult, null, 2)}\n`)
  }

  expect(browserErrors).toEqual([])
  expect(externalRequests).toEqual([])
  console.log('[首次看板烟测] 210 行；默认30天 monthly_revenue 求和=28,393；切换7天=6,794.4；真实 SVG 路径与7个原始点已断言。')
  console.log('[首次看板烟测] console.error、pageerror、HTTP 5xx、外部请求均为0；截图仅含仓库合成样例。')
})
