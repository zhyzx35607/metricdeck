import type { Page } from '@playwright/test'
import { expect, test, waitForNativePdf } from './fixtures/native-pdf'
import { readFile, readdir } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'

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

async function inspectTrendPixels(page: Page, svg: string, png: Buffer, expectedColor: string, expectedWidth: number) {
  const analysisPage = await page.context().newPage()
  try {
    return await analysisPage.evaluate(async ({ svg, pngBase64, expected, expectedWidth }) => {
      const parsed = new DOMParser().parseFromString(svg, 'image/svg+xml')
      const root = document.importNode(parsed.documentElement, true) as unknown as SVGSVGElement
      root.style.position = 'absolute'
      root.style.left = '0'
      root.style.top = '0'
      document.body.replaceChildren(root)
      for (const instance of root.querySelectorAll('use')) {
        const reference = instance.getAttribute('href') ?? instance.getAttribute('xlink:href')
        const source = reference?.startsWith('#') ? root.querySelector(reference) : null
        if (instance.closest('defs') || !source?.querySelector('path[stroke]')) continue
        const group = document.createElementNS('http://www.w3.org/2000/svg', 'g')
        for (const attribute of instance.attributes) {
          if (!['href', 'x', 'y'].includes(attribute.localName)) group.setAttribute(attribute.name, attribute.value)
        }
        group.setAttribute('transform', `${instance.getAttribute('transform') ?? ''} translate(${instance.x.baseVal.value} ${instance.y.baseVal.value})`)
        group.append(source.cloneNode(true))
        instance.replaceWith(group)
      }
      const trendPath = Array.from(root.querySelectorAll('path')).find(path => {
        const style = getComputedStyle(path)
        const pathData = path.getAttribute('d') ?? ''
        const actual = style.stroke.match(/[\d.]+/g)?.slice(0, 3).map(Number)
        return !path.closest('defs') && style.fill === 'none' &&
          (pathData.match(/[CL]/g) ?? []).length >= 4 && !/[zZ]/.test(pathData) &&
          Math.abs(parseFloat(style.strokeWidth) - expectedWidth) < 0.1 &&
          actual?.length === 3 && actual.every((channel, index) => Math.abs(channel - expected[index]!) < 1)
      })
      if (!trendPath) throw new Error('未找到与趋势曲线颜色、宽度、开放路径一致的矢量曲线')
      const bounds = trendPath.getBBox()
      const matrix = trendPath.getScreenCTM()
      if (!matrix) throw new Error('无法计算趋势曲线的打印坐标变换')
      const corners = [
        [bounds.x, bounds.y],
        [bounds.x + bounds.width, bounds.y],
        [bounds.x, bounds.y + bounds.height],
        [bounds.x + bounds.width, bounds.y + bounds.height]
      ].map(([horizontal, vertical]) => new DOMPoint(horizontal, vertical).matrixTransform(matrix))
      const image = new Image()
      image.src = `data:image/png;base64,${pngBase64}`
      await image.decode()
      const viewport = root.getBoundingClientRect()
      const scaleX = image.naturalWidth / viewport.width
      const scaleY = image.naturalHeight / viewport.height
      const padding = Math.ceil(expectedWidth * Math.max(scaleX, scaleY) * 2) + 2
      const left = Math.max(0, Math.floor((Math.min(...corners.map(point => point.x)) - viewport.left) * scaleX) - padding)
      const top = Math.max(0, Math.floor((Math.min(...corners.map(point => point.y)) - viewport.top) * scaleY) - padding)
      const right = Math.min(image.naturalWidth, Math.ceil((Math.max(...corners.map(point => point.x)) - viewport.left) * scaleX) + padding)
      const bottom = Math.min(image.naturalHeight, Math.ceil((Math.max(...corners.map(point => point.y)) - viewport.top) * scaleY) + padding)
      const width = right - left
      const height = bottom - top
      if (width <= 0 || height <= 0) throw new Error('趋势曲线在 PDF 第一页中的边界为空')
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const drawing = canvas.getContext('2d')
      if (!drawing) throw new Error('无法创建 PDF 图片像素校验画布')
      drawing.drawImage(image, 0, 0)
      const pixels = drawing.getImageData(left, top, width, height).data
      let coloredPixels = 0
      let firstColumn = width
      let lastColumn = -1
      for (let offset = 0; offset < pixels.length; offset += 4) {
        if (expected.every((channel, index) => Math.abs(pixels[offset + index]! - channel) <= 16)) {
          coloredPixels += 1
          const column = (offset / 4) % width
          firstColumn = Math.min(firstColumn, column)
          lastColumn = Math.max(lastColumn, column)
        }
      }
      return {
        bounds: { left, top, width, height },
        coloredPixels,
        horizontalCoverage: coloredPixels ? (lastColumn - firstColumn + 1) / width : 0
      }
    }, { svg, pngBase64: png.toString('base64'), expected: colorChannels(expectedColor), expectedWidth })
  } finally {
    await analysisPage.close()
  }
}

test('从工作台创建仪表盘，应用日期与提醒筛选，导出所选图表的打印 PDF', async ({ page, nativePdfDirectory, runtimeErrors }, testInfo) => {
  test.setTimeout(150_000)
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

  await page.evaluate(() => document.fonts.ready)
  const screenshotPath = testInfo.outputPath('报告导出前.png')
  await page.screenshot({ path: screenshotPath, fullPage: true })
  const previousNames = nativePdfDirectory ? await readdir(nativePdfDirectory) : []
  await page.getByTestId('dashboard-pdf-print').click()
  const pdfPath = nativePdfDirectory
    ? await waitForNativePdf(nativePdfDirectory, previousNames)
    : testInfo.outputPath('示例园区能源指标报告.pdf')
  if (!nativePdfDirectory) await page.pdf({ path: pdfPath, format: 'A4', printBackground: true })
  const pdf = await readFile(pdfPath)
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  expect(pdf.byteLength).toBeGreaterThan(1000)

  const pdfInfo = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' })
  expect(pdfInfo.error, pdfInfo.error?.message).toBeUndefined()
  expect(pdfInfo.status, pdfInfo.stderr).toBe(0)
  expect(pdfInfo.stdout).toMatch(/Pages:\s*[1-9]\d*/)
  const pageCount = Number(pdfInfo.stdout.match(/Pages:\s*(\d+)/)![1])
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

  let renderedPngPath: string | undefined
  if (nativePdfDirectory) {
    const renderedBase = testInfo.outputPath('报告第一页')
    const rendered = spawnSync('pdftocairo', ['-png', '-singlefile', '-f', '1', '-l', '1', '-r', '120', pdfPath, renderedBase], { encoding: 'utf8' })
    expect(rendered.error, rendered.error?.message).toBeUndefined()
    expect(rendered.status, rendered.stderr).toBe(0)
    renderedPngPath = `${renderedBase}.png`
    const pixels = await inspectTrendPixels(page, vectorSvg, await readFile(renderedPngPath), trendStroke, trendStrokeWidth)
    expect(pixels.coloredPixels, `趋势曲线局部区域像素：${JSON.stringify(pixels)}`).toBeGreaterThan(50)
    expect(pixels.horizontalCoverage, '精确趋势颜色应覆盖曲线边界内至少一半的横向范围').toBeGreaterThan(0.5)
    console.log(`趋势曲线图片验证通过：${JSON.stringify(pixels)}`)
  }
  expect(runtimeErrors, '导出全程无运行时错误').toEqual([])
  console.log([
    `验证通过：${nativePdfDirectory ? '真实按钮 → Chromium 原生打印 → 另存为 PDF' : '常规 page.pdf 回归'}。`,
    '已验证：图表选择、日期范围、提醒筛选、报告文字、页数与矢量趋势曲线；运行时错误为零。',
    `网页截图：${screenshotPath}`,
    `PDF 文件：${pdfPath}`,
    `PDF 页数：${pageCount}；字节数：${pdf.byteLength}；SHA-256：${createHash('sha256').update(pdf).digest('hex')}`,
    `矢量图证据：${vectorBase}`,
    ...(renderedPngPath ? [`PDF 第一页图片：${renderedPngPath}`] : [])
  ].join('\n'))
})
