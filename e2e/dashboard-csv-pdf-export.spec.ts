import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, test, waitForNativePdf } from './fixtures/native-pdf'

const measures = ['销售额', '订单数'] as const
const savedViews = [
  {
    name: '华东 · 90 天',
    region: '华东',
    period: '90',
    dateFrom: '2025-12-02',
    dateTo: '2026-03-01',
    metrics: { 销售额: '650', 订单数: '10' },
    evidenceName: 'east-90'
  },
  {
    name: '华南 · 30 天',
    region: '华南',
    period: '30',
    dateFrom: '2026-01-31',
    dateTo: '2026-03-01',
    metrics: { 销售额: '150', 订单数: '2' },
    evidenceName: 'south-30'
  }
] as const

function pdfMetricValue(text: string, measure: string): string | undefined {
  const escapedMeasure = measure.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text.match(new RegExp(`(?:^|\\n)\\s*${escapedMeasure}\\s*(?:求和|平均值|均值|计数)?\\s*\\n\\s*([+-]?[\\d,]+(?:\\.\\d+)?)\\s*(?:\\n|$)`, 'u'))?.[1]
}

test('恢复两个 CSV 筛选预设并从真实打印入口导出与页面指标一致的 PDF', async ({ page, nativePdfDirectory, runtimeErrors }, testInfo) => {
  test.setTimeout(180_000)
  const evidenceRoot = process.env.METRICDECK_SAVED_FILTER_VIEWS_EVIDENCE_DIR
  const evidenceDirectory = evidenceRoot ? join(evidenceRoot, 'csv-pdf') : testInfo.outputPath('csv-pdf')
  await mkdir(evidenceDirectory, { recursive: true })

  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 60_000 })
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(
    fileURLToPath(new URL('../public/examples/region-month-sales.csv', import.meta.url))
  )
  await expect(page.getByTestId('csv-file-name')).toContainText('region-month-sales.csv')
  await page.getByTestId('csv-date-column').selectOption('月份')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('csv-measure-订单数').check()
  await page.getByTestId('monthly-target-dimension').selectOption('地区')
  await page.getByTestId('dashboard-view-open').click()

  const dashboard = page.getByTestId('dashboard-views')
  for (const savedView of savedViews) {
    await page.getByTestId('csv-period').selectOption(savedView.period)
    await page.getByTestId('monthly-target-region').selectOption(savedView.region)
    await dashboard.getByTestId('dashboard-filter-preset-name').fill(savedView.name)
    await dashboard.getByTestId('dashboard-filter-preset-save').click()
    await expect(dashboard.getByRole('button', { name: `应用筛选预设：${savedView.name}`, exact: true })).toBeVisible()
  }

  await page.getByTestId('csv-period').selectOption('7')
  await page.getByTestId('monthly-target-region').selectOption('华北')
  const completedExports: Array<Record<string, unknown>> = []

  for (const savedView of savedViews) {
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByTestId('csv-scorecards-open').click()
    await expect(page.getByTestId('csv-file-name')).toContainText('region-month-sales.csv')
    await page.getByTestId('dashboard-view-open').click()
    await dashboard.getByRole('button', { name: `应用筛选预设：${savedView.name}`, exact: true }).click()
    await expect(dashboard.getByTestId('dashboard-filter-preset-active')).toHaveText(savedView.name)
    await expect(page.getByTestId('csv-date-column')).toHaveValue('月份')
    await expect(page.getByTestId('csv-period')).toHaveValue(savedView.period)
    await expect(page.getByTestId('monthly-target-dimension')).toHaveValue('地区')
    await expect(page.getByTestId('monthly-target-region')).toHaveValue(savedView.region)

    const pageMetrics: Record<string, string> = {}
    const chartPaths: Record<string, string> = {}
    for (const measure of measures) {
      const metricValue = dashboard.getByTestId(`view-card-kpi-${measure}`).locator('.metric-value')
      await expect(metricValue).toHaveText(savedView.metrics[measure])
      pageMetrics[measure] = (await metricValue.innerText()).trim()
      const chartPath = dashboard.getByTestId(`view-card-chart-${measure}`).locator('.chart-series')
      await expect(chartPath).toHaveAttribute('d', /M[\d.\s,-]+/)
      chartPaths[measure] = (await chartPath.getAttribute('d'))!
    }

    const pageScreenshotPath = join(evidenceDirectory, `${savedView.evidenceName}.page.png`)
    const reportScreenshotPath = join(evidenceDirectory, `${savedView.evidenceName}.report.png`)
    const metricsPath = join(evidenceDirectory, `${savedView.evidenceName}.metrics.json`)
    const pageEvidence = {
      preset: savedView.name,
      sourceName: 'region-month-sales.csv',
      filters: {
        dateColumn: await page.getByTestId('csv-date-column').inputValue(),
        period: await page.getByTestId('csv-period').inputValue(),
        dimension: await page.getByTestId('monthly-target-dimension').inputValue(),
        region: await page.getByTestId('monthly-target-region').inputValue(),
        dateFrom: savedView.dateFrom,
        dateTo: savedView.dateTo
      },
      expectedMetrics: savedView.metrics,
      pageMetrics,
      chartPaths,
      pageScreenshotPath
    }
    await writeFile(metricsPath, `${JSON.stringify(pageEvidence, null, 2)}\n`)
    await page.screenshot({ path: pageScreenshotPath, fullPage: true })

    await page.getByTestId('csv-dashboard').locator('[data-testid="csv-pdf-export-open"], [data-testid="dashboard-pdf-export-open"]').click()
    const report = page.getByTestId('dashboard-pdf-report')
    await expect(report).toBeVisible()
    await expect(report).toContainText('region-month-sales.csv')
    await expect(report).toContainText('月份')
    await expect(report).toContainText(new RegExp(`地区[：:为]\\s*${savedView.region}`))
    await expect(report).toContainText(new RegExp(`${savedView.period}\\s*天`))
    await expect(report).toContainText(`${savedView.dateFrom} 至 ${savedView.dateTo}`)

    const reportMetrics: Record<string, string> = {}
    for (const measure of measures) {
      const reportMetric = report.locator('.report-chart').filter({ hasText: measure }).locator('.metric-value')
      await expect(reportMetric).toHaveText(pageMetrics[measure]!)
      reportMetrics[measure] = (await reportMetric.innerText()).trim()
    }
    await expect(report.locator('.report-chart svg')).toHaveCount(measures.length)
    const reportPaths = await report.locator('svg path').evaluateAll(paths => paths.map(path => path.getAttribute('d')))
    for (const measure of measures) expect(reportPaths).toContain(chartPaths[measure])
    const reportSvgPath = join(evidenceDirectory, `${savedView.evidenceName}.charts.json`)
    await writeFile(reportSvgPath, `${JSON.stringify(await report.locator('svg').evaluateAll(elements => elements.map(element => element.outerHTML)), null, 2)}\n`)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: reportScreenshotPath, fullPage: true })

    const previousNames = nativePdfDirectory ? await readdir(nativePdfDirectory) : []
    await page.getByTestId('dashboard-pdf-print').click()
    const pdfPath = nativePdfDirectory
      ? await waitForNativePdf(nativePdfDirectory, previousNames)
      : join(evidenceDirectory, `${savedView.evidenceName}.pdf`)
    if (!nativePdfDirectory) await page.pdf({ path: pdfPath, format: 'A4', printBackground: true })
    const pdf = await readFile(pdfPath)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pdf.byteLength).toBeGreaterThan(1000)

    const pdfInfo = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' })
    expect(pdfInfo.error, pdfInfo.error?.message).toBeUndefined()
    expect(pdfInfo.status, pdfInfo.stderr).toBe(0)
    expect(pdfInfo.stdout).toMatch(/Pages:\s*[1-9]\d*/)
    const pdfInfoPath = join(evidenceDirectory, `${savedView.evidenceName}.pdfinfo.txt`)
    await writeFile(pdfInfoPath, pdfInfo.stdout)

    const pdfText = spawnSync('pdftotext', [pdfPath, '-'], { encoding: 'utf8' })
    expect(pdfText.error, pdfText.error?.message).toBeUndefined()
    expect(pdfText.status, pdfText.stderr).toBe(0)
    const pdfTextPath = join(evidenceDirectory, `${savedView.evidenceName}.pdf.txt`)
    await writeFile(pdfTextPath, pdfText.stdout)
    expect(pdfText.stdout).toContain('region-month-sales.csv')
    expect(pdfText.stdout).toContain('月份')
    expect(pdfText.stdout).toMatch(new RegExp(`地区[：:为]\\s*${savedView.region}`))
    expect(pdfText.stdout).toMatch(new RegExp(`${savedView.period}\\s*天`))
    expect(pdfText.stdout).toMatch(new RegExp(`${savedView.dateFrom}\\s*至\\s*${savedView.dateTo}`))
    const pdfMetrics: Record<string, string> = {}
    for (const measure of measures) {
      const printedValue = pdfMetricValue(pdfText.stdout, measure)
      expect(printedValue, `${savedView.name} 的 PDF 应包含与页面一致的 ${measure} KPI`).toBe(pageMetrics[measure])
      pdfMetrics[measure] = printedValue!
    }

    const renderedPageBase = join(evidenceDirectory, `${savedView.evidenceName}.pdf-page-1`)
    const renderedPage = spawnSync('pdftocairo', ['-png', '-singlefile', '-f', '1', '-l', '1', '-r', '120', pdfPath, renderedPageBase], { encoding: 'utf8' })
    expect(renderedPage.error, renderedPage.error?.message).toBeUndefined()
    expect(renderedPage.status, renderedPage.stderr).toBe(0)

    const exportEvidence = {
      ...pageEvidence,
      reportMetrics,
      pdfMetrics,
      reportScreenshotPath,
      reportSvgPath,
      pdfPath,
      pdfTextPath,
      pdfInfoPath,
      renderedPagePath: `${renderedPageBase}.png`,
      nativePrint: Boolean(nativePdfDirectory),
      pdfPages: Number(pdfInfo.stdout.match(/Pages:\s*(\d+)/)![1]),
      pdfBytes: pdf.byteLength,
      pdfSha256: createHash('sha256').update(pdf).digest('hex')
    }
    await writeFile(metricsPath, `${JSON.stringify(exportEvidence, null, 2)}\n`)
    await testInfo.attach(`${savedView.evidenceName}-metrics`, { path: metricsPath, contentType: 'application/json' })
    completedExports.push(exportEvidence)
    console.log(`CSV 筛选预设 PDF 校验通过：${JSON.stringify(exportEvidence)}`)
    await page.getByRole('button', { name: '关闭 PDF 导出', exact: true }).click()
    await expect(report).toBeHidden()
  }

  expect(completedExports[0]!.pageMetrics).not.toEqual(completedExports[1]!.pageMetrics)
  expect(completedExports[0]!.chartPaths).not.toEqual(completedExports[1]!.chartPaths)
  expect(runtimeErrors, '两次恢复筛选与 PDF 导出全程无运行时错误').toEqual([])
  await writeFile(join(evidenceDirectory, 'summary.json'), `${JSON.stringify({ exports: completedExports, runtimeErrors }, null, 2)}\n`)
  console.log(`CSV PDF 页面截图、原始指标、PDF 文字及渲染图证据：${evidenceDirectory}`)
})
