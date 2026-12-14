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
  expect(browserErrors).toEqual([])
})

test('指标详情时间序列 CSV 按本期导出样例观测', async ({ page }) => {
  const browserErrors = monitorBrowserErrors(page)
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'))
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('metric-detail-open-revenue-example-average-order-amount').click()

  const dialog = page.getByTestId('metric-detail-dialog')
  const currentStart = dialog.getByTestId('comparison-current-start')
  const currentEnd = dialog.getByTestId('comparison-current-end')
  const exportButton = dialog.getByTestId('metric-detail-export-csv')
  const observations = dialog.getByRole('region', { name: '指标观测历史' }).locator('tbody tr')

  async function expectDownload(filename: string, rows: string[]) {
    const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
    expect(download.suggestedFilename()).toBe(filename)
    const bytes = await readFile(await download.path())
    expect(bytes).toEqual(Buffer.from(['\uFEFF日期,指标值', ...rows].join('\r\n'), 'utf8'))
  }

  await currentStart.fill('')
  await currentEnd.fill('')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-09-16', '2026-10-16', '2026-11-15', '2026-12-14'])
  await expect(observations.locator('td:last-child')).toHaveText([
    /^82(?:\.00)? \$ \/ 单$/,
    /^86(?:\.00)? \$ \/ 单$/,
    /^90(?:\.00)? \$ \/ 单$/,
    /^96(?:\.00)? \$ \/ 单$/
  ])

  await currentStart.fill('2026-10-16')
  await currentEnd.fill('2026-11-15')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-10-16', '2026-11-15'])
  const filteredFilename = 'metricdeck-平均订单金额-2026-10-16_2026-11-15.csv'
  const filteredRows = ['2026-10-16,86', '2026-11-15,90']
  await expectDownload(filteredFilename, filteredRows)

  await dialog.getByTestId('comparison-previous-start').fill('2026-09-16')
  await dialog.getByTestId('comparison-previous-end').fill('2026-09-16')
  await expect(dialog.getByTestId('comparison-previous-period')).toHaveText('2026-09-16 至 2026-09-16')
  await expectDownload(filteredFilename, filteredRows)

  await currentEnd.fill('2026-12-14')
  await currentStart.fill('2026-12-14')
  await expectDownload('metricdeck-平均订单金额-2026-12-14_2026-12-14.csv', ['2026-12-14,96'])

  await dialog.getByTestId('metric-detail-close').click()
  await page.getByTestId('metric-detail-open-metric-cost-per-order').click()
  await expectDownload('metricdeck-每单成本-2026-12-14_2026-12-14.csv', ['2026-12-14,12.4'])

  await currentEnd.fill('2026-12-16')
  await currentStart.fill('2026-12-15')
  await expect(exportButton).toBeDisabled()
  await expect(dialog.getByTestId('metric-detail-export-empty')).toHaveText('当前日期范围内没有带日期的观测记录，无法导出时间序列。')
  await Promise.all([
    expect(page.waitForEvent('download', { timeout: 500 })).rejects.toThrow(errors.TimeoutError),
    exportButton.evaluate(button => (button as HTMLButtonElement).click())
  ])
  expect(browserErrors).toEqual([])
})
