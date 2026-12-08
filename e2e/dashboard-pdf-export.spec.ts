import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'

test('选择当前仪表盘趋势图并生成可打开的打印 PDF 报告', async ({ page }, testInfo) => {
  await page.goto('/')
  await page.getByTestId('scenario-smart-campus').click()

  const dashboardTrend = page.locator('.dashboard-grid .dashboard-slot[data-card="trend"] svg').first()
  await expect(dashboardTrend).toBeVisible()

  await page.getByTestId('dashboard-pdf-export-open').click()
  const report = page.getByTestId('dashboard-pdf-report')
  const trendSelection = page.getByTestId('dashboard-pdf-select-card-4')
  const reportTrend = page.getByTestId('dashboard-pdf-chart-card-4')

  await expect(report).toBeVisible()
  await expect(trendSelection).toBeChecked()
  await trendSelection.uncheck()
  await expect(reportTrend).toHaveCount(0)
  await trendSelection.check()
  await expect(reportTrend).toBeVisible()
  await expect(reportTrend.locator('svg')).toHaveCount(1)
  await expect(report).toContainText('极光生态园区空间与能源驾驶舱')
  await expect(report).toContainText('电网负载')
  await expect(report).toContainText('00:00')
  await expect(report).toContainText('21:00')
  const chartDescription = '测试说明：本报告使用当前筛选下的电网负载趋势数据。'
  await reportTrend.getByRole('textbox', { name: '电网负载 图表说明' }).fill(chartDescription)

  await page.getByTestId('dashboard-pdf-print').click()
  const pdfPath = testInfo.outputPath('极光生态园区指标报告.pdf')
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true })
  const pdf = await readFile(pdfPath)
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  expect(pdf.byteLength).toBeGreaterThan(1000)

  const pdfInfo = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' })
  if (pdfInfo.status === 0) {
    expect(pdfInfo.stdout).toMatch(/Pages:\s*[1-9]\d*/)
  }
  const pdfText = spawnSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' })
  if (pdfText.status === 0) {
    expect(pdfText.stdout).toContain('极光生态园区空间与能源驾驶舱')
    expect(pdfText.stdout).toContain('电网负载')
    expect(pdfText.stdout).toContain(chartDescription)
  }
})
