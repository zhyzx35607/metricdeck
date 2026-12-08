import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'

test('导入原创销售 CSV，比较两个周期、地区贡献及离线报告', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(resolve(process.cwd(), 'public/examples/period-comparison-sales.csv'))
  await page.getByTestId('csv-date-column').selectOption('日期')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('csv-aggregation').selectOption('sum')
  await page.getByTestId('period-comparison-open').click()

  const panel = page.getByTestId('period-comparison')
  await expect(panel).toBeVisible()
  await expect(page.getByTestId('period-date-column')).toHaveValue('日期')
  await expect(page.getByTestId('period-measure-column')).toHaveValue('销售额')
  await expect(page.getByTestId('period-aggregation')).toContainText('求和')
  await page.getByTestId('period-current-start').fill('2026-03-08')
  await page.getByTestId('period-current-end').fill('2026-03-14')
  await page.getByTestId('period-previous-start').fill('2026-03-01')
  await page.getByTestId('period-previous-end').fill('2026-03-07')

  await expect(page.getByTestId('period-current-total')).toHaveText('395')
  await expect(page.getByTestId('period-previous-total')).toHaveText('320')
  await expect(page.getByTestId('period-change')).toHaveText('+75')
  await expect(page.getByTestId('period-change-percent')).toHaveText('+23.4%')
  await expect(panel.getByText('本期 · 7 天')).toBeVisible()
  await expect(page.getByTestId('period-comparison-chart')).toBeVisible()

  await page.getByTestId('period-dimension').selectOption('地区')
  const expectedRegions = new Map([
    ['华中', ['70', '0', '+70', '不适用（对照值为 0）']],
    ['华西', ['0', '40', '-40', '-100%']],
    ['华东', ['170', '130', '+40', '+30.8%']],
    ['华北', ['30', '50', '-20', '-40%']],
    ['华南', ['100', '80', '+20', '+25%']],
    ['（空白）', ['25', '20', '+5', '+25%']]
  ])
  for (const [region, values] of expectedRegions) {
    await expect(page.getByTestId(`period-group-${region}`).locator('td')).toHaveText(values)
  }

  const reportPath = testInfo.outputPath('周期比较报告.html')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('period-export-html').click()
  ])
  await download.saveAs(reportPath)
  const html = await readFile(reportPath, 'utf8')
  expect(html).toContain('2026-03-08 至 2026-03-14（7 天）')
  expect(html).toContain('2026-03-01 至 2026-03-07（7 天）')
  expect(html).toContain('395')
  expect(html).toContain('320')
  expect(html).toContain('华中')
  expect(html).toContain('华西')

  const offlinePage = await page.context().newPage()
  await offlinePage.goto(pathToFileURL(reportPath).href)
  await expect(offlinePage.getByRole('heading', { name: 'period-comparison-sales' })).toBeVisible()
  await expect(offlinePage.getByRole('main')).toContainText('395')
  await expect(offlinePage.getByRole('main')).toContainText('2026-03-08 至 2026-03-14（7 天）')
  await expect(offlinePage.getByRole('main')).toContainText('华西')
  await offlinePage.close()

  await page.getByTestId('period-current-start').fill('2026-03-01')
  await page.getByTestId('period-current-end').fill('2026-03-07')
  await page.getByTestId('period-previous-equal-length').click()
  await expect(page.getByTestId('period-previous-start')).toHaveValue('2026-02-22')
  await expect(page.getByTestId('period-previous-end')).toHaveValue('2026-02-28')
  await expect(page.getByTestId('period-previous-total')).toHaveText('0')
  await expect(page.getByTestId('period-change')).toHaveText('+320')
  await expect(page.getByTestId('period-change-percent')).toHaveText('不适用（对照值为 0）')
  await expect(page.getByTestId('period-zero-baseline')).toContainText('对照期总值为 0')
  await expect(page.getByTestId('period-group-华东').locator('td').nth(3)).toContainText('对照值为 0')
})
