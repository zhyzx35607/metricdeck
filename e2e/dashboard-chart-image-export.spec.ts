import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

test('导出当前筛选下的单张仪表盘趋势图 PNG', async ({ page }, testInfo) => {
  test.setTimeout(90_000)

  await page.addInitScript(() => {
    Object.defineProperty(window, '__chartExportSvg', { configurable: true, writable: true, value: '' })
    const createObjectURL = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (object: Blob | MediaSource) => {
      if (object instanceof Blob && object.type.startsWith('image/svg+xml')) {
        void object.text().then(svg => { (window as Window & { __chartExportSvg?: string }).__chartExportSvg = svg })
      }
      return createObjectURL(object)
    }
  })
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  const chooserPromise = page.waitForEvent('filechooser')
  await page.getByText('选择 CSV 文件').click()
  const chooser = await chooserPromise
  await chooser.setFiles(resolve(process.cwd(), 'public/examples/region-month-sales.csv'))

  await page.getByTestId('csv-date-column').selectOption('月份')
  await page.getByTestId('csv-period').selectOption('90')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('csv-measure-订单数').uncheck()
  await page.getByTestId('monthly-target-dimension').selectOption('地区')
  await page.getByTestId('monthly-target-region').selectOption('华南')
  await page.getByTestId('dashboard-view-open').click()

  const dashboard = page.getByTestId('dashboard-views')
  const chart = dashboard.getByTestId('view-card-chart-销售额')
  await expect(dashboard.getByTestId('view-card-kpi-销售额').locator('.metric-value')).toHaveText('150')
  await expect(chart.locator('.chart-series')).toHaveAttribute('d', /.+/)
  await expect(chart.locator('svg')).toContainText('2026-03')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    chart.getByTestId('dashboard-chart-image-download').click()
  ])
  expect(download.suggestedFilename()).toMatch(/^销售额_.+\.png$/)
  await expect.poll(() => page.evaluate(() => (window as Window & { __chartExportSvg?: string }).__chartExportSvg ?? '')).toContain('筛选条件：日期列：月份；最近 90 天；聚合方式：求和；地区：华南')
  const exportedSvg = await page.evaluate(() => (window as Window & { __chartExportSvg?: string }).__chartExportSvg ?? '')
  expect(exportedSvg).toContain('销售额')
  expect(exportedSvg).toContain('时间范围：2025-12-02 至 2026-03-01')
  expect(exportedSvg).toContain(await chart.locator('.chart-series').getAttribute('d'))
  const imagePath = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(imagePath)
  const png = await readFile(imagePath)
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  expect(png.byteLength).toBeGreaterThan(1000)

  // Decode the downloaded file in the browser and inspect its real pixels:
  // both the chart and its report context must have been rasterized.
  const pixels = await page.evaluate(async (base64) => {
    const image = new Image()
    image.src = `data:image/png;base64,${base64}`
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    let nonWhite = 0
    let colored = 0
    for (let index = 0; index < data.length; index += 4) {
      const red = data[index]!
      const green = data[index + 1]!
      const blue = data[index + 2]!
      if (red < 245 || green < 245 || blue < 245) nonWhite += 1
      if (Math.max(red, green, blue) - Math.min(red, green, blue) > 30) colored += 1
    }
    return { width: image.naturalWidth, height: image.naturalHeight, nonWhite, colored }
  }, png.toString('base64'))
  expect(pixels.width).toBe(1200)
  expect(pixels.height).toBeGreaterThan(400)
  expect(pixels.nonWhite).toBeGreaterThan(1000)
  expect(pixels.colored).toBeGreaterThan(100)
})
