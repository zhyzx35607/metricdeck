import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

test('按最近 7 天和渠道筛选销售记录，下载并核对明细 CSV', async ({ page }, testInfo) => {
  const consoleErrors: string[] = []
  const pageErrors: string[] = []
  const serverErrors: string[] = []
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('response', response => {
    if (response.status() >= 500) serverErrors.push(`${response.status()} ${response.url()}`)
  })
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
  expect(consoleErrors).toEqual([])
  expect(pageErrors).toEqual([])
  expect(serverErrors).toEqual([])
})
