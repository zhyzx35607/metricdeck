import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'

function colorChannels(color: string): number[] {
  const match = color.match(/rgba?\(\s*([\d.]+)(%)?\s*,\s*([\d.]+)(%)?\s*,\s*([\d.]+)(%)?/)
  if (!match) throw new Error(`无法解析图表颜色：${color}`)
  return [1, 3, 5].map(index => Number(match[index]) * (match[index + 1] ? 2.55 : 1))
}

function hasVectorStroke(svg: string, expectedColor: string, expectedWidth: number): boolean {
  const expected = colorChannels(expectedColor)
  return [...svg.matchAll(/<path\b([^>]*)>/g)].some(([, attributes]) => {
    const stroke = attributes?.match(/\bstroke="([^"]+)"/)
    const strokeWidth = attributes?.match(/\bstroke-width="([^"]+)"/)
    const pathData = attributes?.match(/\bd="([^"]+)"/)
    if (!stroke || !strokeWidth || !pathData || !attributes?.includes('fill="none"')) return false
    let actual: number[]
    try {
      actual = colorChannels(stroke[1]!)
    } catch {
      return false
    }
    const segmentCount = (pathData[1]!.match(/[CL]/g) ?? []).length
    return segmentCount >= 4 && !/[zZ]/.test(pathData[1]!) &&
      Math.abs(Number(strokeWidth[1]) - expectedWidth) < 0.1 &&
      actual.every((channel, index) => Math.abs(channel - expected[index]!) < 1)
  })
}

test('报告采用内容高度，不继承看板趋势卡片的零基准 flex 布局', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/')
  const trendCard = page.locator('.dashboard-grid .dashboard-slot[data-card="trend"]')
  await expect(trendCard).toHaveCount(1)
  const trendCardId = await trendCard.getAttribute('data-card-id')
  expect(trendCardId).toBeTruthy()
  await page.addStyleTag({ content: '.trend-chart-drilldown-layout > .deck-panel.trend-panel { flex: 1 1 0; }' })
  await page.getByTestId('dashboard-pdf-export-open').click()
  const selections = page.locator('[data-testid^="dashboard-pdf-select-"]')
  for (const selection of await selections.all()) await selection.uncheck()
  await page.getByTestId(`dashboard-pdf-select-${trendCardId}`).check()
  const reportTrend = page.getByTestId(`dashboard-pdf-chart-${trendCardId}`)
  const trendPanel = reportTrend.getByTestId('spark-trend-chart')
  const trendPath = reportTrend.getByTestId('trend-primary-path')
  await expect.poll(() => trendPanel.evaluate(element => element.clientHeight)).toBeGreaterThan(100)
  await expect(trendPath).toBeInViewport()
  await page.emulateMedia({ media: 'print' })
  await expect.poll(() => trendPanel.evaluate(element => element.clientHeight)).toBeGreaterThan(100)
  await expect(trendPath).toBeInViewport()
})

test('从工作台创建仪表盘，应用日期与提醒筛选，导出所选图表的打印 PDF', async ({ page }, testInfo) => {
  test.setTimeout(150_000)
  const runtimeErrors: string[] = []
  page.on('console', message => {
    if (message.type() === 'error') runtimeErrors.push(`console.error: ${message.text()}`)
  })
  page.on('pageerror', error => runtimeErrors.push(`pageerror: ${error.message}`))
  page.on('response', response => {
    if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()}: ${response.url()}`)
  })

  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 60_000 })
  await page.locator('.deck-main-title').waitFor()

  const dashboardTitle = '示例园区能源指标仪表盘'
  await page.getByTestId('open-studio-btn').click()
  const studioDrawer = page.getByTestId('live-studio-drawer')
  await expect(studioDrawer).toBeVisible()
  await page.getByLabel('根据描述生成仪表盘').fill(dashboardTitle)
  await page.getByRole('button', { name: '生成离线预览' }).click()
  await expect(studioDrawer).toBeHidden()
  await expect(page.locator('.deck-main-title')).toHaveText(dashboardTitle)

  // Set explicit dates through the real JSON editor so the printed report has a deterministic range.
  await page.getByTestId('open-studio-btn').click()
  await expect(studioDrawer).toBeVisible()
  const jsonEditor = page.getByTestId('json-editor-textarea')
  await jsonEditor.scrollIntoViewIfNeeded()
  const sample = JSON.parse(await jsonEditor.inputValue()) as {
    trend: { points: Array<{ timestamp: string }> }
    updatedAt: string
  }
  const dates = Array.from({ length: 8 }, (_, index) => `2026-12-${String(index + 1).padStart(2, '0')}`)
  sample.trend.points = sample.trend.points.map((point, index) => ({ ...point, timestamp: dates[index]! }))
  sample.updatedAt = '2026-12-08T21:00:00Z'
  await jsonEditor.fill(JSON.stringify(sample, null, 2))
  await expect(page.getByTestId('json-validation-status')).toContainText('结构有效')
  await page.getByTestId('apply-json-btn').click()

  const dashboardTrend = page.locator('.dashboard-grid .dashboard-slot[data-card="trend"]')
  const dashboardAlerts = page.locator('.dashboard-grid .dashboard-slot[data-card="alerts"]')
  await expect(dashboardTrend).toHaveCount(1)
  await expect(dashboardAlerts).toHaveCount(1)
  const trendCardId = await dashboardTrend.getAttribute('data-card-id')
  const alertsCardId = await dashboardAlerts.getAttribute('data-card-id')
  expect(trendCardId).toBeTruthy()
  expect(alertsCardId).toBeTruthy()
  const sourceTrendPath = dashboardTrend.locator('[data-testid="trend-primary-path"]')
  await expect(sourceTrendPath).toHaveAttribute('d', /[CL].*[CL].*[CL]/)

  await dashboardAlerts.getByTestId('alert-filter-warning').click()
  await expect(dashboardAlerts.getByTestId('alert-filter-warning')).toHaveClass(/is-active/)
  const warningRows = dashboardAlerts.locator('.alert-row.sev-warning')
  await expect(warningRows).not.toHaveCount(0)
  await expect(dashboardAlerts.locator('.alert-row:not(.sev-warning)')).toHaveCount(0)
  const warningMessage = await warningRows.first().locator('.alert-msg').innerText()

  await page.getByTestId('dashboard-pdf-export-open').click()
  const report = page.getByTestId('dashboard-pdf-report')
  const trendSelection = page.getByTestId(`dashboard-pdf-select-${trendCardId}`)
  const alertsSelection = page.getByTestId(`dashboard-pdf-select-${alertsCardId}`)
  const reportTrend = page.getByTestId(`dashboard-pdf-chart-${trendCardId}`)
  const reportAlerts = page.getByTestId(`dashboard-pdf-chart-${alertsCardId}`)

  await expect(report).toBeVisible()
  await expect(trendSelection).toBeChecked()
  await trendSelection.uncheck()
  await expect(reportTrend).toHaveCount(0)
  const selections = page.locator('[data-testid^="dashboard-pdf-select-"]')
  for (let index = 0; index < await selections.count(); index++) {
    await selections.nth(index).uncheck()
  }
  await expect(page.getByTestId('dashboard-pdf-print')).toBeDisabled()
  await trendSelection.check()
  await alertsSelection.check()
  await expect(report.locator('.report-chart')).toHaveCount(2)
  await expect(reportTrend).toBeVisible()
  await expect(reportAlerts).toBeVisible()
  await expect(reportAlerts.getByTestId('alert-filter-warning')).toHaveClass(/is-active/)
  await expect(reportAlerts.locator('.alert-row.sev-warning')).not.toHaveCount(0)
  await expect(reportAlerts.locator('.alert-row:not(.sev-warning)')).toHaveCount(0)
  await expect(reportTrend.locator('svg')).toHaveCount(1)
  await expect(report).toContainText(dashboardTitle)
  await expect(report).toContainText('2026-12-01 至 2026-12-08')
  await expect(report).toContainText('电网负载')
  await expect(report).toContainText('2026-12-01')
  await expect(report).toContainText('2026-12-08')
  await expect(reportTrend.locator('svg')).toContainText('2026-12-01')
  await expect(reportTrend.locator('svg')).toContainText('2026-12-08')
  const reportTrendPath = reportTrend.locator('[data-testid="trend-primary-path"]')
  const trendStroke = await reportTrendPath.evaluate(element => getComputedStyle(element).stroke)
  const trendStrokeWidth = await reportTrendPath.evaluate(element => parseFloat(getComputedStyle(element).strokeWidth))
  await expect(reportTrendPath).toHaveAttribute('d', /[CL].*[CL].*[CL]/)
  await expect(reportTrendPath).toBeInViewport()
  const chartDescription = '测试说明：本报告使用当前筛选下的电网负载趋势数据。'
  await reportTrend.getByRole('textbox', { name: '电网负载 图表说明' }).fill(chartDescription)

  const pdfPath = testInfo.outputPath('示例园区能源指标报告.pdf')
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true })
  const pdf = await readFile(pdfPath)
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  expect(pdf.byteLength).toBeGreaterThan(1000)

  const pdfInfo = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' })
  expect(pdfInfo.error, pdfInfo.error?.message).toBeUndefined()
  expect(pdfInfo.status, pdfInfo.stderr).toBe(0)
  expect(pdfInfo.stdout).toMatch(/Pages:\s*[1-9]\d*/)
  const pdfText = spawnSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' })
  expect(pdfText.error, pdfText.error?.message).toBeUndefined()
  expect(pdfText.status, pdfText.stderr).toBe(0)
  expect(pdfText.stdout).toContain(dashboardTitle)
  expect(pdfText.stdout).toMatch(/日期范围：\s*2026-12-01\s*至\s*2026-12-08/)
  expect(pdfText.stdout).toContain('电网负载')
  expect(pdfText.stdout).toContain(warningMessage)
  expect(pdfText.stdout).toContain(chartDescription)

  const vectorBase = testInfo.outputPath('报告图表矢量')
  const vectorResult = spawnSync('pdftocairo', ['-svg', '-f', '1', '-l', '1', pdfPath, vectorBase], { encoding: 'utf8' })
  expect(vectorResult.error, vectorResult.error?.message).toBeUndefined()
  expect(vectorResult.status, vectorResult.stderr).toBe(0)
  const vectorSvg = await readFile(vectorBase, 'utf8')
  expect(hasVectorStroke(vectorSvg, trendStroke, trendStrokeWidth)).toBe(true)

  await page.evaluate(() => {
    window.addEventListener('beforeprint', () => {
      document.documentElement.dataset.pdfPrintStarted = 'true'
    }, { once: true })
  })
  await page.getByTestId('dashboard-pdf-print').click()
  await expect(page.locator('html')).toHaveAttribute('data-pdf-print-started', 'true')
  expect(runtimeErrors, 'PDF 导出期间的浏览器运行错误').toEqual([])

  console.log(JSON.stringify({
    pdfPath,
    pages: Number(pdfInfo.stdout.match(/Pages:\s*([1-9]\d*)/)?.[1]),
    bytes: pdf.byteLength,
    textVerified: true,
    vectorVerified: true,
    runtimeErrors: runtimeErrors.length
  }, null, 2))
})
