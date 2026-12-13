import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'

function sumCsvRange(csv: string, startDate: string, endDate: string): number | null {
  const [headerLine, ...dataLines] = csv.trim().split(/\r?\n/)
  const headers = headerLine.split(',')
  const dateIndex = headers.indexOf('日期')
  const measureIndex = headers.indexOf('销售额')
  const values = dataLines.flatMap((line) => {
    const fields = line.split(',')
    const date = fields[dateIndex]
    const rawValue = fields[measureIndex]?.trim()
    if (date < startDate || date > endDate || !rawValue) return []
    const value = Number(rawValue)
    return Number.isFinite(value) ? [value] : []
  })

  return values.length ? values.reduce((total, value) => total + value, 0) : null
}

test('导入原创销售 CSV，比较两个周期、地区贡献及离线报告', async ({ page }, testInfo) => {
  test.setTimeout(90_000)
  const csvPath = resolve(process.cwd(), 'public/examples/period-comparison-sales.csv')
  const csv = await readFile(csvPath, 'utf8')
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(csvPath)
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

  const currentTotal = sumCsvRange(csv, '2026-03-08', '2026-03-14')
  const previousTotal = sumCsvRange(csv, '2026-03-01', '2026-03-07')
  expect(currentTotal).toBe(395)
  expect(previousTotal).toBe(320)
  const change = currentTotal! - previousTotal!
  const changePercent = change / Math.abs(previousTotal!) * 100
  expect(change).toBe(75)
  expect(changePercent).toBeCloseTo(23.4375)

  await expect(page.getByTestId('period-current-total')).toHaveText(String(currentTotal))
  await expect(page.getByTestId('period-previous-total')).toHaveText(String(previousTotal))
  await expect(page.getByTestId('period-change')).toHaveText(`+${change}`)
  await expect(page.getByTestId('period-change-percent')).toHaveText(`+${changePercent.toLocaleString('zh-CN', { maximumFractionDigits: 1 })}%`)
  console.info(`[周期对比冒烟] 2026-03-08..14=${currentTotal}, 2026-03-01..07=${previousTotal}, 差值=+${change}, 变化=+${changePercent.toFixed(1)}%`)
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
  const refreshedCurrentTotal = sumCsvRange(csv, '2026-03-01', '2026-03-07')
  const zeroBaseline = sumCsvRange(csv, '2026-02-22', '2026-02-28')
  expect(refreshedCurrentTotal).toBe(320)
  expect(zeroBaseline).toBe(0)
  const refreshedChange = refreshedCurrentTotal! - zeroBaseline!
  expect(refreshedChange).toBe(320)
  await expect(page.getByTestId('period-current-total')).toHaveText(String(refreshedCurrentTotal))
  await expect(page.getByTestId('period-previous-total')).toHaveText(String(zeroBaseline))
  await expect(page.getByTestId('period-change')).toHaveText(`+${refreshedChange}`)
  await expect(page.getByTestId('period-change-percent')).toHaveText('不适用（对照值为 0）')
  await expect(page.getByTestId('period-zero-baseline')).toContainText('对照期总值为 0')
  await expect(page.getByTestId('period-group-华东').locator('td').nth(3)).toContainText('对照值为 0')
  console.info(`[周期对比冒烟] 即时刷新 2026-03-01..07=${refreshedCurrentTotal}, 2026-02-22..28=${zeroBaseline}, 差值=+${refreshedChange}, 基准为零时百分比不适用`)

  await page.getByTestId('period-current-start').fill('2026-03-15')
  await page.getByTestId('period-current-end').fill('2026-03-21')
  await page.getByTestId('period-previous-start').fill('2026-03-22')
  await page.getByTestId('period-previous-end').fill('2026-03-28')
  expect(sumCsvRange(csv, '2026-03-15', '2026-03-21')).toBeNull()
  expect(sumCsvRange(csv, '2026-03-22', '2026-03-28')).toBeNull()
  await expect(page.getByTestId('period-current-total')).toHaveText('无数据')
  await expect(page.getByTestId('period-previous-total')).toHaveText('无数据')
  await expect(page.getByTestId('period-change')).toHaveText('无数据')
  await expect(page.getByTestId('period-change-percent')).toHaveText('无数据')
  await expect(page.getByTestId('period-no-data')).toHaveText('本期和对照期均没有可计算的指标值，差额和变化百分比均无数据。')
  await expect(panel.getByText('所选区间内没有可比较的分组数据。')).toBeVisible()
  console.info('[周期对比冒烟] 两个空区间均显示无数据，并明确提示无法计算差额和变化百分比')
})

test('周期比较拆解变化来源、钻取分组明细并保留选择', async ({ page }) => {
  test.setTimeout(90_000)
  const csvPath = resolve(process.cwd(), 'public/examples/change-drivers-sales.csv')
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(csvPath)
  await page.getByTestId('csv-date-column').selectOption('日期')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('csv-aggregation').selectOption('sum')
  await page.getByTestId('period-comparison-open').click()

  await page.getByTestId('period-current-start').fill('2026-03-08')
  await page.getByTestId('period-current-end').fill('2026-03-14')
  await page.getByTestId('period-previous-start').fill('2026-03-01')
  await page.getByTestId('period-previous-end').fill('2026-03-07')
  await page.getByTestId('period-dimension').selectOption('渠道')

  await expect(page.getByTestId('period-current-total')).toHaveText('680')
  await expect(page.getByTestId('period-previous-total')).toHaveText('580')
  await expect(page.getByTestId('period-change')).toHaveText('+100')
  await page.getByTestId('period-change-drivers-open').click()

  const drivers = page.getByTestId('period-change-drivers')
  await expect(drivers).toBeVisible()
  await expect(page.getByTestId('period-change-driver-reconciliation')).toContainText('分组变化合计 +100')
  await expect(page.getByTestId('period-change-driver-reconciliation')).toContainText('指标总变化 +100')
  await expect(page.getByTestId('period-change-driver-reconciliation')).toContainText('分组与总变化一致')
  await expect(page.getByTestId('change-driver-group-线上商城')).toContainText('+120')
  await expect(page.getByTestId('change-driver-group-直营网点')).toContainText('-50')
  await expect(page.getByTestId('change-driver-group-合作伙伴')).toContainText('+30')

  await page.getByTestId('change-driver-open-线上商城').click()
  const detail = page.getByTestId('period-change-driver-detail')
  await expect(detail).toBeVisible()
  await expect(detail).toContainText('渠道 · 线上商城')
  await expect(detail.locator('[data-testid^="period-change-driver-record-"]')).toHaveCount(14)
  await page.getByTestId('period-change-driver-back').click()
  await expect(drivers).toBeVisible()
  await expect(page.getByTestId('period-current-start')).toHaveValue('2026-03-08')
  await expect(page.getByTestId('period-current-end')).toHaveValue('2026-03-14')
  await expect(page.getByTestId('period-previous-start')).toHaveValue('2026-03-01')
  await expect(page.getByTestId('period-previous-end')).toHaveValue('2026-03-07')
  await expect(page.getByTestId('period-dimension')).toHaveValue('渠道')

  await page.getByTestId('period-current-start').fill('2026-03-04')
  await page.getByTestId('period-current-end').fill('2026-03-04')
  await page.getByTestId('period-previous-start').fill('2026-03-01')
  await page.getByTestId('period-previous-end').fill('2026-03-01')
  await expect(page.getByTestId('period-current-total')).toHaveText('78')
  await expect(page.getByTestId('period-previous-total')).toHaveText('78')
  await expect(page.getByTestId('period-change')).toHaveText('0')
  await expect(page.getByTestId('period-change-driver-reconciliation')).toContainText('分组变化合计 0')
  await expect(page.getByTestId('period-change-driver-reconciliation')).toContainText('分组与总变化一致')
  await expect(page.getByTestId('change-driver-group-线上商城')).toContainText('+1')
  await expect(page.getByTestId('change-driver-group-直营网点')).toContainText('-1')
  await expect(page.getByTestId('change-driver-group-合作伙伴')).toContainText('0')

  await page.getByTestId('period-change-drivers-close').click()
  await page.getByTestId('period-comparison-close').click()
  await page.getByTestId('csv-aggregation').selectOption('average')
  await page.getByTestId('period-comparison-open').click()
  await page.getByTestId('period-current-start').fill('2026-03-08')
  await page.getByTestId('period-current-end').fill('2026-03-14')
  await page.getByTestId('period-previous-start').fill('2026-03-01')
  await page.getByTestId('period-previous-end').fill('2026-03-07')
  await expect(page.getByTestId('period-change-drivers-unavailable')).toBeVisible()
  await expect(page.getByTestId('period-change-drivers-open')).toHaveCount(0)
})
