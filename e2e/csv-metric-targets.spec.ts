import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

async function setTarget(page: Page, metric: string, value: string, direction: 'higher' | 'lower', name: string) {
  const editor = page.getByTestId(`dashboard-target-editor-${metric}`)
  await editor.locator('summary').click()
  await editor.getByTestId(`dashboard-target-value-${metric}`).fill(value)
  await editor.getByTestId(`dashboard-target-direction-${metric}`).selectOption(direction)
  await editor.getByTestId(`dashboard-target-name-${metric}`).fill(name)
  await editor.getByTestId(`dashboard-target-save-${metric}`).click()
}

async function expectTargetPng(page: Page, chart: Locator, name: string, series: string, testInfo: TestInfo) {
  const targetColor = await chart.locator('.chart-target-line').evaluate(line =>
    getComputedStyle(line).stroke.match(/[\d.]+/g)!.slice(0, 3).map(Number)
  )
  await page.evaluate(() => { (window as Window & { __targetExportSvg?: string }).__targetExportSvg = '' })
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    chart.getByTestId('dashboard-chart-image-download').click()
  ])
  await expect.poll(() => page.evaluate(() => (window as Window & { __targetExportSvg?: string }).__targetExportSvg ?? '')).toContain(name)
  const svg = await page.evaluate(() => (window as Window & { __targetExportSvg?: string }).__targetExportSvg ?? '')
  expect(svg).toContain('chart-target-line')
  expect(svg).toContain(series)
  const imagePath = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(imagePath)
  const png = await readFile(imagePath)
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  // Inspect the downloaded PNG itself: a long row of target-colored pixels
  // distinguishes the rasterized horizontal line from its text label.
  const pixels = await page.evaluate(async ({ base64, color }) => {
    const image = new Image()
    image.src = `data:image/png;base64,${base64}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    let longestTargetRow = 0
    for (let y = 0; y < canvas.height; y += 1) {
      let matches = 0
      for (let x = 0; x < canvas.width; x += 1) {
        const index = (y * canvas.width + x) * 4
        if (data[index + 3]! > 200 && color.every((channel, offset) => Math.abs(data[index + offset]! - channel) < 15)) matches += 1
      }
      longestTargetRow = Math.max(longestTargetRow, matches)
    }
    return { width: canvas.width, height: canvas.height, longestTargetRow }
  }, { base64: png.toString('base64'), color: targetColor })
  expect(pixels.width).toBe(1200)
  expect(pixels.height).toBeGreaterThan(400)
  expect(pixels.longestTargetRow).toBeGreaterThan(200)
  await testInfo.attach(`${name}.png`, { path: imagePath, contentType: 'image/png' })
}

test('真实 CSV 的目标设置、保存刷新与折线/柱状图 PNG 保持一致', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    const createObjectURL = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (object: Blob | MediaSource) => {
      if (object instanceof Blob && object.type.startsWith('image/svg+xml')) {
        void object.text().then(svg => { (window as Window & { __targetExportSvg?: string }).__targetExportSvg = svg })
      }
      return createObjectURL(object)
    }
  })
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(resolve(process.cwd(), 'public/examples/metric-targets-sales-defects.csv'))
  await page.getByTestId('csv-date-column').selectOption('日期')
  await page.getByTestId('csv-period').selectOption('7')
  for (const metric of ['销售额', '缺陷率']) await page.getByTestId(`csv-measure-${metric}`).check()

  // Configure the original scorecard page, then follow the real dashboard flow.
  await setTarget(page, '销售额', '170000', 'higher', '销售冲刺线')
  await expect(page.getByTestId('csv-target-line-销售额')).toContainText('销售冲刺线 · 170,000')
  await expect(page.getByTestId('csv-target-status-销售额')).toContainText('最新有效值 160,000')
  await page.getByTestId('dashboard-view-open').click()
  const dashboard = page.getByTestId('dashboard-views')
  await setTarget(page, '缺陷率', '1.5', 'lower', '缺陷率上限')
  await dashboard.getByTestId('dashboard-chart-type-缺陷率').selectOption('bar')
  await expect(dashboard.getByTestId('view-card-kpi-销售额').locator('.metric-value')).toHaveText('960,000')
  await expect(dashboard.getByTestId('dashboard-target-status-销售额')).toContainText('最新有效值 160,000')
  await expect(dashboard.getByTestId('dashboard-target-status-销售额')).toContainText('未达标')
  await expect(dashboard.getByTestId('dashboard-target-status-销售额')).toContainText('还差 10,000')
  await expect(dashboard.getByTestId('dashboard-target-status-缺陷率')).toContainText('最新有效值 2')
  await expect(dashboard.getByTestId('dashboard-target-status-缺陷率')).toContainText('还需降低 0.5')
  await dashboard.getByTestId('dashboard-view-name').fill('销售与质量目标复盘')
  await dashboard.getByTestId('dashboard-view-save').click()
  await expect(dashboard.locator('.saved-view').filter({ hasText: '销售与质量目标复盘' })).toBeVisible()

  await page.reload()
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('dashboard-view-open').click()
  await dashboard.locator('.saved-view').filter({ hasText: '销售与质量目标复盘' }).locator('.saved-view-select').click()
  for (const [metric, value, direction, name] of [
    ['销售额', '170000', 'higher', '销售冲刺线'],
    ['缺陷率', '1.5', 'lower', '缺陷率上限']
  ]) {
    await dashboard.getByTestId(`dashboard-target-editor-${metric}`).locator('summary').click()
    await expect(dashboard.getByTestId(`dashboard-target-value-${metric}`)).toHaveValue(value!)
    await expect(dashboard.getByTestId(`dashboard-target-direction-${metric}`)).toHaveValue(direction!)
    await expect(dashboard.getByTestId(`dashboard-target-name-${metric}`)).toHaveValue(name!)
    await expect(dashboard.getByTestId(`dashboard-target-line-${metric}`)).toContainText(name!)
  }
  await expect(dashboard.getByTestId('dashboard-target-status-销售额')).toContainText('还差 10,000')
  await expect(dashboard.getByTestId('dashboard-target-status-缺陷率')).toContainText('还需降低 0.5')
  await expect(dashboard.getByTestId('dashboard-chart-type-缺陷率')).toHaveValue('bar')
  await expectTargetPng(page, dashboard.getByTestId('view-card-chart-销售额'), '销售冲刺线', 'chart-series', testInfo)
  await expectTargetPng(page, dashboard.getByTestId('view-card-chart-缺陷率'), '缺陷率上限', 'chart-bar', testInfo)
  await dashboard.screenshot({ path: resolve(process.cwd(), '.tmp/metric-targets-dashboard.png') })
  await page.getByTestId('dashboard-view-open').click()
  await expect(page.getByTestId('csv-target-status-缺陷率')).toContainText('还需降低 0.5')
  await expect(page.getByTestId('csv-chart-type-缺陷率')).toHaveValue('bar')
  expect(errors).toEqual([])
})

test('零目标使用最新有效值，当前范围暂无数据时保留目标线', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles({
    name: 'zero-and-missing-targets.csv', mimeType: 'text/csv',
    buffer: Buffer.from('日期,地区,销售额\n2026-11-01,无近况,50\n2026-12-06,正常,5\n2026-12-07,正常,0\n2026-12-08,正常,\n2026-12-08,无近况,\n')
  })
  await page.getByTestId('csv-date-column').selectOption('日期')
  await page.getByTestId('csv-period').selectOption('7')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('monthly-target-dimension').selectOption('地区')
  await page.getByTestId('monthly-target-region').selectOption('正常')
  await page.getByTestId('dashboard-view-open').click()
  await setTarget(page, '销售额', '0', 'higher', '零基准线')
  const dashboard = page.getByTestId('dashboard-views')
  const status = dashboard.getByTestId('dashboard-target-status-销售额')
  await expect(dashboard.getByTestId('view-card-kpi-销售额').locator('.metric-value')).toHaveText('5')
  for (const text of ['最新有效值 0', '刚好达标', '与目标持平', '零目标按差额判断']) await expect(status).toContainText(text)
  await page.getByTestId('monthly-target-region').selectOption('无近况')
  await expect(status).toContainText('最新有效值：暂无数据')
  await expect(status).toContainText('暂无有效数据')
  await expect(dashboard.getByTestId('dashboard-target-line-销售额')).toContainText('零基准线 · 0')
  await expect(dashboard.getByTestId('view-card-chart-销售额')).toContainText('暂无有效数据，目标线将保留显示。')
  await expect(dashboard).not.toContainText(/NaN|Infinity/)
  await page.getByTestId('monthly-target-region').selectOption('正常')
  await expect(status).toContainText('最新有效值 0')
  await dashboard.getByTestId('dashboard-target-clear-销售额').click()
  await expect(status).toHaveCount(0)
  await expect(dashboard.getByTestId('dashboard-target-line-销售额')).toHaveCount(0)
})
