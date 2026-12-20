import { errors, expect, test, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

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

test('按最近 7 天和渠道筛选销售记录，下载并核对明细 CSV', async ({ page }, testInfo) => {
  const browserErrors = monitorBrowserErrors(page)
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  const exportButton = page.getByTestId('csv-export-filtered-details')
  await expect(exportButton).toBeDisabled()
  await page.getByTestId('csv-file-input').setInputFiles(resolve('public/examples/change-drivers-sales.csv'))
  await page.getByTestId('csv-date-column').selectOption('日期')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('csv-aggregation').selectOption('sum')
  await page.getByTestId('csv-period').selectOption('7')
  await page.getByTestId('monthly-target-dimension').selectOption('渠道')
  await page.getByTestId('monthly-target-region').selectOption('线上商城')
  await expect(page.getByTestId('csv-kpi-销售额').locator('.metric-value')).toHaveText('420')
  await expect(page.getByTestId('csv-filtered-details-empty')).toHaveCount(0)
  await expect(page.locator('[aria-labelledby="preview-title"] .section-heading span')).toHaveText('共 7 行 · 显示 6 行 · 3 列')
  await expect(page.locator('[aria-labelledby="preview-title"] tbody tr')).toHaveCount(6)
  await expect(page.locator('[aria-labelledby="preview-title"] thead')).toContainText('日期（日期）')
  await expect(page.locator('[aria-labelledby="preview-title"] thead')).toContainText('指标值（销售额）')
  await expect(page.locator('[aria-labelledby="preview-title"] tbody')).toContainText('线上商城')
  await page.screenshot({ path: testInfo.outputPath('filtered-sales-details.png'), fullPage: true })

  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  expect(download.suggestedFilename()).toBe('change-drivers-sales-filtered-details.csv')
  const path = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(path)
  const csv = await readFile(path, 'utf8')
  expect(csv).toBe([
    '\uFEFF日期（日期）,指标值（销售额）,业务维度（渠道）',
    '2026-03-08,60,线上商城',
    '2026-03-09,57,线上商城',
    '2026-03-10,62,线上商城',
    '2026-03-11,58,线上商城',
    '2026-03-12,61,线上商城',
    '2026-03-13,59,线上商城',
    '2026-03-14,63,线上商城'
  ].join('\r\n'))
  await expect(page.getByTestId('csv-export-filtered-details-status')).toHaveText('已下载 7 行筛选明细（2026-03-08 至 2026-03-14）。')
  expect(browserErrors).toEqual([])
})

test('指标详情时间序列 CSV 按本期导出样例观测', async ({ page }, testInfo) => {
  const browserErrors = monitorBrowserErrors(page)
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'))
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('metric-detail-open-metric-revenue').click()

  const dialog = page.getByTestId('metric-detail-dialog')
  const currentStart = dialog.getByTestId('comparison-current-start')
  const currentEnd = dialog.getByTestId('comparison-current-end')
  const exportButton = dialog.getByTestId('metric-detail-export-csv')
  const observations = dialog.getByRole('region', { name: '指标观测历史' }).locator('tbody tr')

  async function expectDownload(filename: string, rows: string[]) {
    const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
    expect(download.suggestedFilename()).toBe(filename)
    const path = testInfo.outputPath(filename)
    await download.saveAs(path)
    const bytes = await readFile(path)
    expect(bytes).toEqual(Buffer.from(['\uFEFF日期,指标值', ...rows].join('\r\n'), 'utf8'))
  }

  await currentStart.fill('')
  await currentEnd.fill('')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-10-01', '2026-10-31', '2026-11-30', '2026-12-14'])
  await expect(observations.locator('td:last-child')).toHaveText(['0 $', '280,000 $', '640,000 $', '720,000 $'])

  await currentStart.fill('2026-10-31')
  await currentEnd.fill('2026-11-30')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-10-31', '2026-11-30'])
  const filteredFilename = 'metricdeck-季度收入-2026-10-31_2026-11-30.csv'
  const filteredRows = ['2026-10-31,280000', '2026-11-30,640000']
  await expectDownload(filteredFilename, filteredRows)

  await dialog.getByTestId('comparison-previous-start').fill('2026-10-01')
  await dialog.getByTestId('comparison-previous-end').fill('2026-10-01')
  await expect(dialog.getByTestId('comparison-previous-period')).toHaveText('2026-10-01 至 2026-10-01')
  await expectDownload(filteredFilename, filteredRows)

  await currentEnd.fill('2026-12-14')
  await currentStart.fill('2026-12-14')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-12-14'])
  await expectDownload('metricdeck-季度收入-2026-12-14_2026-12-14.csv', ['2026-12-14,720000'])

  await dialog.getByTestId('metric-detail-close').click()
  await page.getByTestId('metric-detail-open-metric-cost-per-order').click()
  await expectDownload('metricdeck-每单成本-2026-12-14_2026-12-14.csv', ['2026-12-14,12.4'])

  await currentStart.fill('')
  await currentEnd.fill('')
  await currentStart.fill('2026-12-15')
  await currentEnd.fill('2026-12-16')
  await expect(observations).toHaveCount(0)
  await expect(exportButton).toBeDisabled()
  await expect(dialog.getByTestId('metric-detail-export-empty')).toHaveText('当前日期范围内没有带日期的观测记录，无法导出时间序列。')
  await page.screenshot({ path: testInfo.outputPath('metric-detail-zero-results.png'), fullPage: true })
  await Promise.all([
    expect(page.waitForEvent('download', { timeout: 500 })).rejects.toThrow(errors.TimeoutError),
    exportButton.evaluate(button => (button as HTMLButtonElement).click())
  ])
  expect(browserErrors).toEqual([])
})

test('指标详情继承看板日期筛选并将导出同步到看板', async ({ page }, testInfo) => {
  const browserErrors = monitorBrowserErrors(page)
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()

  const dashboardStart = page.getByTestId('derived-date-start')
  const dashboardEnd = page.getByTestId('derived-date-end')
  await dashboardStart.fill('2026-10-01')
  await dashboardEnd.fill('2026-10-31')

  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const dialog = page.getByTestId('metric-detail-dialog')
  const currentStart = dialog.getByTestId('comparison-current-start')
  const currentEnd = dialog.getByTestId('comparison-current-end')
  const exportButton = dialog.getByTestId('metric-detail-export-csv')
  const observations = dialog.getByRole('region', { name: '指标观测历史' }).locator('tbody tr')

  await expect(currentStart).toHaveValue('2026-10-01')
  await expect(currentEnd).toHaveValue('2026-10-31')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-10-01', '2026-10-31'])
  await page.screenshot({ path: testInfo.outputPath('filtered-detail-2026-10.png'), fullPage: true })
  await expectDownload('metricdeck-季度收入-2026-10-01_2026-10-31.csv', [
    '2026-10-01,0',
    '2026-10-31,280000'
  ])

  await currentStart.fill('2026-11-30')
  await currentEnd.fill('2026-11-30')
  await expect(dashboardStart).toHaveValue('2026-11-30')
  await expect(dashboardEnd).toHaveValue('2026-11-30')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-11-30'])
  await page.screenshot({ path: testInfo.outputPath('filtered-detail-2026-11.png'), fullPage: true })
  await expectDownload('metricdeck-季度收入-2026-11-30_2026-11-30.csv', ['2026-11-30,640000'])

  await page.getByTestId('metric-detail-close').click()
  await expect(dialog).not.toBeVisible()
  await expect(dashboardStart).toHaveValue('2026-11-30')
  await expect(dashboardEnd).toHaveValue('2026-11-30')
  await page.reload()
  await expect(dashboardStart).toHaveValue('2026-11-30')
  await expect(dashboardEnd).toHaveValue('2026-11-30')
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  await expect(currentStart).toHaveValue('2026-11-30')
  await expect(currentEnd).toHaveValue('2026-11-30')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-11-30'])
  await expect(observations).toContainText('640,000')
  await page.getByTestId('metric-detail-close').click()
  await page.getByTestId('derived-date-clear').click()
  await expect(dashboardStart).toHaveValue('')
  await expect(dashboardEnd).toHaveValue('')
  await page.reload()
  await expect(dashboardStart).toHaveValue('')
  await expect(dashboardEnd).toHaveValue('')
  expect(browserErrors).toEqual([])

  async function expectDownload(filename: string, rows: string[]) {
    const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
    expect(download.suggestedFilename()).toBe(filename)
    const path = testInfo.outputPath(filename)
    await download.saveAs(path)
    const bytes = await readFile(path)
    expect(bytes).toEqual(Buffer.from(['\uFEFF日期,指标值', ...rows].join('\r\n'), 'utf8'))
  }
})
