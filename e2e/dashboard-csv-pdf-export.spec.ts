import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Page } from '@playwright/test'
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
  return text.match(new RegExp(`(?:^|\\n)\\s*${escapedMeasure}\\s*(?:求和|平均值|均值|计数|SUM|COUNT|AVG)?\\s*\\n\\s*([+-]?[\\d,]+(?:\\.\\d+)?)\\s*(?:\\n|$)`, 'u'))?.[1]
}

interface ChartStyle {
  stroke: string
  strokeWidth: number
  dots: Array<{ horizontal: number; vertical: number; radius: number; fill: string }>
}

async function inspectPrintedChartPixels(page: Page, svg: string, png: Buffer, chartStyles: ChartStyle[]) {
  const analysisPage = await page.context().newPage()
  try {
    return await analysisPage.evaluate(async ({ svg, pngBase64, chartStyles }) => {
      const channels = (color: string) => color.match(/[\d.]+/g)?.slice(0, 3).map(Number) ?? []
      const sameColor = (actual: string, expected: string) => {
        const actualChannels = channels(actual)
        const expectedChannels = channels(expected)
        return actualChannels.length === 3 && expectedChannels.length === 3 &&
          actualChannels.every((channel, index) => Math.abs(channel - expectedChannels[index]!) < 1)
      }
      const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml')
      const root = document.importNode(parsed.documentElement, true) as unknown as SVGSVGElement
      root.style.position = 'absolute'
      root.style.left = '0'
      root.style.top = '0'
      document.body.replaceChildren(root)
      for (const instance of root.querySelectorAll('use')) {
        const reference = instance.getAttribute('href') ?? instance.getAttribute('xlink:href')
        const source = reference?.startsWith('#') ? root.querySelector(reference) : null
        if (instance.closest('defs') || !source?.querySelector('path[stroke], path[fill]')) continue
        const group = document.createElementNS('http://www.w3.org/2000/svg', 'g')
        for (const attribute of instance.attributes) {
          if (!['href', 'x', 'y'].includes(attribute.localName)) group.setAttribute(attribute.name, attribute.value)
        }
        group.setAttribute('transform', `${instance.getAttribute('transform') ?? ''} translate(${instance.x.baseVal.value} ${instance.y.baseVal.value})`)
        group.append(source.cloneNode(true))
        instance.replaceWith(group)
      }
      const image = new Image()
      image.src = `data:image/png;base64,${pngBase64}`
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const drawing = canvas.getContext('2d')
      if (!drawing) throw new Error('无法创建 PDF 图表像素校验画布')
      drawing.drawImage(image, 0, 0)
      const viewport = root.getBoundingClientRect()
      const scaleHorizontal = image.naturalWidth / viewport.width
      const scaleVertical = image.naturalHeight / viewport.height
      const shapes = []
      for (const shape of root.querySelectorAll<SVGGraphicsElement>('path, circle')) {
        if (shape.closest('defs')) continue
        const style = getComputedStyle(shape)
        const bounds = shape.getBoundingClientRect()
        if (bounds.width <= 0 || bounds.height <= 0) continue
        const isDot = bounds.width / bounds.height > 0.9 && bounds.width / bounds.height < 1.1 &&
          chartStyles.some(chart => chart.dots.some(dot => sameColor(style.fill, dot.fill)))
        const pathData = shape.getAttribute('d') ?? ''
        const isSeries = style.fill === 'none' && /[CL]/.test(pathData) && !/[zZ]/.test(pathData) &&
          chartStyles.some(chart => sameColor(style.stroke, chart.stroke) && Math.abs(parseFloat(style.strokeWidth) - chart.strokeWidth) < 0.1)
        if (!isDot && !isSeries) continue
        const expected = channels(isDot ? style.fill : style.stroke)
        const left = Math.max(0, Math.floor((bounds.left - viewport.left) * scaleHorizontal) - 4)
        const top = Math.max(0, Math.floor((bounds.top - viewport.top) * scaleVertical) - 4)
        const right = Math.min(image.naturalWidth, Math.ceil((bounds.right - viewport.left) * scaleHorizontal) + 4)
        const bottom = Math.min(image.naturalHeight, Math.ceil((bounds.bottom - viewport.top) * scaleVertical) + 4)
        if (right <= left || bottom <= top) throw new Error('PDF 图表超出打印页面')
        const pixels = drawing.getImageData(left, top, right - left, bottom - top).data
        let coloredPixels = 0
        const columns = new Set<number>()
        for (let offset = 0; offset < pixels.length; offset += 4) {
          if (expected.every((channel, index) => Math.abs(pixels[offset + index]! - channel) <= 16)) {
            coloredPixels += 1
            columns.add((offset / 4) % (right - left))
          }
        }
        shapes.push({
          kind: isDot ? 'dot' : 'series',
          fill: style.fill,
          horizontal: (bounds.left + bounds.width / 2 - viewport.left) * scaleHorizontal,
          vertical: (bounds.top + bounds.height / 2 - viewport.top) * scaleVertical,
          radiusHorizontal: bounds.width * scaleHorizontal / 2,
          radiusVertical: bounds.height * scaleVertical / 2,
          bounds: { left, top, width: right - left, height: bottom - top },
          coloredPixels,
          horizontalCoverage: columns.size / (right - left)
        })
      }
      return shapes
    }, { svg, pngBase64: png.toString('base64'), chartStyles })
  } finally {
    await analysisPage.close()
  }
}

test('恢复两个 CSV 筛选预设并从真实打印入口导出与页面指标一致的 PDF', async ({ page, nativePdfDirectory, runtimeErrors }, testInfo) => {
  test.setTimeout(180_000)
  test.skip(!nativePdfDirectory, '此用例只验证 Chromium 原生打印；请通过 scripts/smoke_saved_filter_views.mjs 运行。')
  const nativeOutputDirectory = nativePdfDirectory!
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
    const reportChartStyles: ChartStyle[] = []
    for (const measure of measures) {
      const reportChart = report.locator('.report-chart').filter({ hasText: measure })
      const reportMetric = reportChart.locator('.metric-value')
      await expect(reportMetric).toHaveText(pageMetrics[measure]!)
      reportMetrics[measure] = (await reportMetric.innerText()).trim()
      await expect(reportChart.locator('.chart-series')).toHaveAttribute('d', chartPaths[measure]!)
      const chartStyle = await reportChart.locator('svg').evaluate(element => {
        const series = element.querySelector('.chart-series')!
        const style = getComputedStyle(series)
        return {
          stroke: style.stroke,
          strokeWidth: parseFloat(style.strokeWidth),
          dots: Array.from(element.querySelectorAll<SVGCircleElement>('.chart-dot')).map(dot => ({
            horizontal: dot.cx.baseVal.value,
            vertical: dot.cy.baseVal.value,
            radius: dot.r.baseVal.value,
            fill: getComputedStyle(dot).fill
          }))
        }
      })
      expect(chartStyle.dots.length).toBeGreaterThan(0)
      reportChartStyles.push(chartStyle)
    }
    await expect(report.locator('.report-chart svg')).toHaveCount(measures.length)
    const reportPaths = await report.locator('svg path').evaluateAll(paths => paths.map(path => path.getAttribute('d')))
    for (const measure of measures) expect(reportPaths).toContain(chartPaths[measure])
    const reportSvgPath = join(evidenceDirectory, `${savedView.evidenceName}.charts.json`)
    await writeFile(reportSvgPath, `${JSON.stringify(await report.locator('svg').evaluateAll(elements => elements.map(element => element.outerHTML)), null, 2)}\n`)
    await page.evaluate(() => document.fonts.ready)
    await page.screenshot({ path: reportScreenshotPath, fullPage: true })

    const previousNames = await readdir(nativeOutputDirectory)
    await page.getByTestId('dashboard-pdf-print').click()
    const pdfPath = await waitForNativePdf(nativeOutputDirectory, previousNames)
    const pdf = await readFile(pdfPath)
    expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
    expect(pdf.byteLength).toBeGreaterThan(1000)

    const pdfInfo = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' })
    expect(pdfInfo.error, pdfInfo.error?.message).toBeUndefined()
    expect(pdfInfo.status, pdfInfo.stderr).toBe(0)
    const pdfInfoPath = join(evidenceDirectory, `${savedView.evidenceName}.pdfinfo.txt`)
    await writeFile(pdfInfoPath, pdfInfo.stdout)
    const pdfPages = Number(pdfInfo.stdout.match(/Pages:\s*(\d+)/)?.[1])
    expect(pdfPages, '两张指标图表的报告不应出现空白尾页或图表分页溢出').toBeGreaterThanOrEqual(1)
    expect(pdfPages).toBeLessThanOrEqual(measures.length)
    expect(pdfInfo.stdout).toMatch(/Page size:\s*[\d.]+ x [\d.]+ pts \(A4\)/)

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

    const renderedPages = []
    const printedShapes = []
    for (let pageNumber = 1; pageNumber <= pdfPages; pageNumber += 1) {
      const renderedPageBase = join(evidenceDirectory, `${savedView.evidenceName}.pdf-page-${pageNumber}`)
      const renderedPagePath = `${renderedPageBase}.png`
      const vectorPagePath = `${renderedPageBase}.svg`
      for (const argumentsList of [
        ['-png', '-singlefile', '-f', String(pageNumber), '-l', String(pageNumber), '-r', '120', pdfPath, renderedPageBase],
        ['-svg', '-f', String(pageNumber), '-l', String(pageNumber), pdfPath, vectorPagePath]
      ]) {
        const rendering = spawnSync('pdftocairo', argumentsList, { encoding: 'utf8' })
        expect(rendering.error, rendering.error?.message).toBeUndefined()
        expect(rendering.status, rendering.stderr).toBe(0)
      }
      const shapes = await inspectPrintedChartPixels(page, await readFile(vectorPagePath, 'utf8'), await readFile(renderedPagePath), reportChartStyles)
      printedShapes.push(...shapes.map(shape => ({ ...shape, pageNumber })))
      renderedPages.push({ pageNumber, renderedPagePath, vectorPagePath, shapes })
    }
    const printedDots = printedShapes.filter(shape => shape.kind === 'dot')
    expect(printedDots).toHaveLength(reportChartStyles.reduce((count, chart) => count + chart.dots.length, 0))
    let dotOffset = 0
    for (const [chartIndex, chartStyle] of reportChartStyles.entries()) {
      const chartDots = printedDots.slice(dotOffset, dotOffset + chartStyle.dots.length)
      dotOffset += chartStyle.dots.length
      const firstDot = chartDots[0]!
      const firstSourceDot = chartStyle.dots[0]!
      for (const [dotIndex, printedDot] of chartDots.entries()) {
        const sourceDot = chartStyle.dots[dotIndex]!
        expect(printedDot.pageNumber, `${measures[chartIndex]} 不应跨页截断`).toBe(firstDot.pageNumber)
        expect(printedDot.coloredPixels, `${measures[chartIndex]} 第 ${dotIndex + 1} 个数据点必须实际打印`).toBeGreaterThan(4)
        const relativeHorizontal = (printedDot.horizontal - firstDot.horizontal) * firstSourceDot.radius / firstDot.radiusHorizontal
        const relativeVertical = (printedDot.vertical - firstDot.vertical) * firstSourceDot.radius / firstDot.radiusVertical
        expect(Math.abs(relativeHorizontal - (sourceDot.horizontal - firstSourceDot.horizontal))).toBeLessThan(1)
        expect(Math.abs(relativeVertical - (sourceDot.vertical - firstSourceDot.vertical))).toBeLessThan(1)
      }
    }
    const printedSeries = printedShapes.filter(shape => shape.kind === 'series')
    expect(printedSeries).toHaveLength(reportChartStyles.filter(chart => chart.dots.length > 1).length)
    for (const series of printedSeries) {
      expect(series.coloredPixels, 'PDF 趋势线必须有可见的实际像素').toBeGreaterThan(20)
      expect(series.horizontalCoverage).toBeGreaterThan(0.5)
    }

    const exportEvidence = {
      ...pageEvidence,
      reportMetrics,
      pdfMetrics,
      reportScreenshotPath,
      reportSvgPath,
      reportChartStyles,
      pdfPath,
      pdfTextPath,
      pdfInfoPath,
      renderedPages,
      nativePrint: true,
      pdfPages,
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

  for (const measure of measures) {
    expect((completedExports[0]!.pageMetrics as Record<string, string>)[measure]).not.toBe((completedExports[1]!.pageMetrics as Record<string, string>)[measure])
    expect((completedExports[0]!.chartPaths as Record<string, string>)[measure]).not.toBe((completedExports[1]!.chartPaths as Record<string, string>)[measure])
  }
  expect(runtimeErrors, '两次恢复筛选与 PDF 导出全程无运行时错误').toEqual([])
  await writeFile(join(evidenceDirectory, 'summary.json'), `${JSON.stringify({ exports: completedExports, runtimeErrors }, null, 2)}\n`)
  console.log(`CSV PDF 页面截图、原始指标、PDF 文字及渲染图证据：${evidenceDirectory}`)
})
