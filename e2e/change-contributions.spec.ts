import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'

test('导入渠道 CSV，核对求和和记录数贡献并下载明细', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(resolve(process.cwd(), 'e2e/fixtures/channel-contributions.csv'))
  await page.getByTestId('csv-date-column').selectOption('date')
  await page.getByTestId('csv-measure-revenue').check()
  await page.getByTestId('csv-aggregation').selectOption('sum')
  await page.getByTestId('segment-change-open-revenue').click()

  await page.getByTestId('contribution-current-start').fill('2026-02-01')
  await page.getByTestId('contribution-current-end').fill('2026-02-01')
  await page.getByTestId('contribution-previous-start').fill('2026-01-01')
  await page.getByTestId('contribution-previous-end').fill('2026-01-01')
  await page.getByTestId('contribution-dimension').selectOption('channel')

  await expect(page.getByTestId('contribution-current-total')).toHaveText('1,400')
  await expect(page.getByTestId('contribution-previous-total')).toHaveText('1,000')
  await expect(page.getByTestId('contribution-total-change')).toHaveText('+400')

  const expectedRevenue = new Map([
    ['搜索', ['800', '500', '+300']],
    ['社交', ['120', '300', '-180']],
    ['线下', ['0', '200', '-200']],
    ['合作', ['480', '0', '+480']]
  ])
  let revenueContributionTotal = 0
  const csvLines: string[] = []
  for (const [category, values] of expectedRevenue) {
    const row = page.getByTestId(`contribution-row-${category}`)
    await expect(row.locator('td')).toHaveText(values)
    const displayed = await row.locator('td').allInnerTexts()
    revenueContributionTotal += Number(displayed[2]?.replaceAll(',', ''))
    csvLines.push([category, ...displayed.map(value => String(Number(value.replaceAll(',', ''))))].join(','))
  }
  expect(revenueContributionTotal).toBe(400)
  await expect(page.getByTestId('contribution-row-合作')).toContainText('拉高')
  await expect(page.getByTestId('contribution-row-社交')).toContainText('拉低')

  await page.getByTestId('contribution-dimension').selectOption('region')
  await expect(page.getByTestId('contribution-row-华东').locator('td')).toHaveText(['1,280', '500', '+780'])
  await expect(page.getByTestId('contribution-row-华南').locator('td')).toHaveText(['120', '300', '-180'])
  await expect(page.getByTestId('contribution-row-华北').locator('td')).toHaveText(['0', '200', '-200'])
  const regionContributionTotal = await Promise.all(['华东', '华南', '华北'].map(async region => {
    const text = await page.getByTestId(`contribution-row-${region}`).locator('td').nth(2).innerText()
    return Number(text.replaceAll(',', ''))
  })).then(values => values.reduce((sum, value) => sum + value, 0))
  expect(regionContributionTotal).toBe(400)
  await page.getByTestId('contribution-dimension').selectOption('channel')

  await page.getByTestId('contribution-metric-type').selectOption('average')
  await expect(page.locator('.change-contributions').getByRole('status')).toContainText('均值、比例等指标暂不支持变化贡献拆解')
  await expect(page.getByTestId('contribution-total-change')).toHaveCount(0)
  await page.getByTestId('contribution-metric-type').selectOption('sum')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('contribution-export-csv').click()
  ])
  const downloadPath = testInfo.outputPath('channel-contributions.csv')
  await download.saveAs(downloadPath)
  const downloaded = (await readFile(downloadPath, 'utf8')).replace(/^\uFEFF/, '')
  const downloadedLines = downloaded.split(/\r?\n/)
  for (const line of csvLines) expect(downloadedLines).toContain(line)
  expect(downloadedLines).toContain('合计,1400,1000,400')

  await page.getByTestId('contribution-open-count').click()
  await expect(page.getByTestId('contribution-metric-type')).toHaveValue('count')
  await page.getByTestId('contribution-current-start').fill('2026-02-01')
  await page.getByTestId('contribution-current-end').fill('2026-02-01')
  await page.getByTestId('contribution-previous-start').fill('2026-01-01')
  await page.getByTestId('contribution-previous-end').fill('2026-01-01')
  await page.getByTestId('contribution-dimension').selectOption('channel')

  await expect(page.getByTestId('contribution-current-total')).toHaveText('3')
  await expect(page.getByTestId('contribution-previous-total')).toHaveText('3')
  await expect(page.getByTestId('contribution-total-change')).toHaveText('0')
  await expect(page.getByTestId('contribution-zero-net-note')).toBeVisible()
  await expect(page.getByTestId('contribution-row-合作').locator('td')).toHaveText(['1', '0', '+1'])
  await expect(page.getByTestId('contribution-row-线下').locator('td')).toHaveText(['0', '1', '-1'])
})
