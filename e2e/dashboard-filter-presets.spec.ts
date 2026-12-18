import { expect, test, type Locator, type Page } from '@playwright/test'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const salesCsvPath = fileURLToPath(new URL('../public/examples/region-month-sales.csv', import.meta.url))
const evidenceRoot = process.env.METRICDECK_SAVED_FILTER_VIEWS_EVIDENCE_DIR
const evidenceDirectory = evidenceRoot ? join(evidenceRoot, 'filter-presets') : undefined

function monitorBrowser(page: Page) {
  const errors = {
    console: [] as string[],
    page: [] as string[],
    http5xx: [] as string[]
  }
  page.on('console', message => {
    if (message.type() === 'error') errors.console.push(message.text())
  })
  page.on('pageerror', error => errors.page.push(error.message))
  page.on('response', response => {
    if (response.status() >= 500) errors.http5xx.push(`${response.status()} ${response.url()}`)
  })
  return errors
}

async function configureView(page: Page, region: string) {
  await expect(page.getByTestId('csv-file-name')).toContainText(basename(salesCsvPath))
  await page.getByTestId('csv-date-column').selectOption('月份')
  await page.getByTestId('csv-period').selectOption('90')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('csv-measure-订单数').check()
  await page.getByTestId('monthly-target-dimension').selectOption('地区')
  await page.getByTestId('monthly-target-region').selectOption(region)
  await page.getByTestId('dashboard-view-open').click()
}

async function reopenView(page: Page) {
  await page.reload()
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('dashboard-view-open').click()
}

async function savePreset(dashboard: Locator, name: string) {
  await dashboard.getByTestId('dashboard-filter-preset-name').fill(name)
  await dashboard.getByTestId('dashboard-filter-preset-save').click()
  await expect(dashboard.getByRole('button', { name: `应用筛选预设：${name}` })).toBeVisible()
}

async function readMetrics(dashboard: Locator, expected: Record<string, string>) {
  const metrics: Record<string, { value: string; chartPath: string | null }> = {}
  for (const [measure, value] of Object.entries(expected)) {
    const kpi = dashboard.getByTestId(`view-card-kpi-${measure}`).locator('.metric-value')
    const chart = dashboard.getByTestId(`view-card-chart-${measure}`).getByRole('img')
    const chartSeries = chart.locator('.chart-series')
    await expect(kpi).toHaveText(value)
    await expect(chart).toBeVisible()
    await expect(chartSeries).toHaveAttribute('d', /^M\d/)
    metrics[measure] = { value: await kpi.innerText(), chartPath: await chartSeries.getAttribute('d') }
  }
  return metrics
}

async function screenshot(target: Locator, name: string) {
  if (!evidenceDirectory) return
  await target.screenshot({ path: join(evidenceDirectory, name), animations: 'disabled' })
}

async function writeEvidence(name: string, data: unknown) {
  if (!evidenceDirectory) return
  await writeFile(join(evidenceDirectory, name), `${JSON.stringify(data, null, 2)}\n`)
}

test.beforeEach(async () => {
  if (evidenceDirectory) await mkdir(evidenceDirectory, { recursive: true })
})

test('创建、切换、重命名并删除仪表盘筛选预设', async ({ page }) => {
  const browserErrors = monitorBrowser(page)
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(salesCsvPath)
  await configureView(page, '华东')

  const dashboard = page.getByTestId('dashboard-views')
  const activePreset = dashboard.getByTestId('dashboard-filter-preset-active')
  const periodFilter = page.getByTestId('csv-period')
  const regionFilter = page.getByTestId('monthly-target-region')
  const applyPreset = (name: string) => dashboard.getByRole('button', { name: `应用筛选预设：${name}` })
  const readView = async (name: string, region: string, period: string, kpis: Record<string, string>) => {
    await expect(activePreset).toHaveText(name)
    await expect(applyPreset(name)).toHaveAttribute('aria-pressed', 'true')
    await expect(periodFilter).toHaveValue(period)
    await expect(regionFilter).toHaveValue(region)
    await expect(page.getByTestId('csv-date-column')).toHaveValue('月份')
    await expect(page.getByTestId('monthly-target-dimension')).toHaveValue('地区')
    return {
      name: await activePreset.innerText(),
      periodDays: Number(await periodFilter.inputValue()),
      region: await regionFilter.inputValue(),
      metrics: await readMetrics(dashboard, kpis)
    }
  }

  const eastName = '华东 · 90 天'
  const southName = '华南 · 30 天'
  const eastKpis = { 销售额: '650', 订单数: '10' }
  const southKpis = { 销售额: '150', 订单数: '2' }
  await savePreset(dashboard, eastName)

  await periodFilter.selectOption('30')
  await regionFilter.selectOption('华南')
  await expect(activePreset).toHaveText('未命名筛选')
  await expect(applyPreset(eastName)).toHaveAttribute('aria-pressed', 'false')
  await savePreset(dashboard, southName)

  await page.getByTestId('csv-measure-订单数').uncheck()
  await expect(activePreset).toHaveText('未命名筛选')
  await applyPreset(eastName).click()
  await expect(page.getByTestId('csv-measure-订单数')).toBeChecked()
  const east = await readView(eastName, '华东', '90', eastKpis)
  await screenshot(dashboard, 'east-90-days.png')

  await applyPreset(southName).click()
  const south = await readView(southName, '华南', '30', southKpis)
  for (const measure of Object.keys(southKpis)) {
    expect(south.metrics[measure].chartPath).not.toBe(east.metrics[measure].chartPath)
  }
  await screenshot(dashboard, 'south-30-days.png')

  await applyPreset(eastName).click()
  expect(await readView(eastName, '华东', '90', eastKpis)).toEqual(east)

  await reopenView(page)
  const restored = await readView(eastName, '华东', '90', eastKpis)
  expect(restored).toEqual(east)
  await screenshot(dashboard, 'restored-after-reload.png')

  await applyPreset(southName).click()
  expect(await readView(southName, '华南', '30', southKpis)).toEqual(south)

  const renamedSouth = '华南 · 月度复盘'
  await dashboard.getByRole('button', { name: `重命名筛选预设：${southName}` }).click()
  await dashboard.getByTestId('dashboard-filter-preset-rename').fill(renamedSouth)
  await dashboard.getByTestId('dashboard-filter-preset-rename-save').click()
  await expect(applyPreset(renamedSouth)).toBeVisible()
  await expect(applyPreset(southName)).toHaveCount(0)
  await expect(activePreset).toHaveText(renamedSouth)

  await dashboard.getByRole('button', { name: `删除筛选预设：${eastName}` }).click()
  await expect(applyPreset(eastName)).toHaveCount(0)
  await reopenView(page)
  const remainingPresets = dashboard.getByRole('button', { name: /^应用筛选预设：/ })
  await expect(remainingPresets).toHaveCount(1)
  await expect(applyPreset(eastName)).toHaveCount(0)
  await expect(applyPreset(renamedSouth)).toBeVisible()
  const afterDelete = await readView(renamedSouth, '华南', '30', southKpis)
  expect(afterDelete.metrics).toEqual(south.metrics)
  await screenshot(dashboard, 'after-delete.png')

  await dashboard.getByRole('button', { name: `删除筛选预设：${renamedSouth}` }).click()
  await expect(activePreset).toHaveText('未命名筛选')
  await expect(remainingPresets).toHaveCount(0)
  await expect(periodFilter).toHaveValue('30')
  await expect(regionFilter).toHaveValue('华南')
  expect(await readMetrics(dashboard, southKpis)).toEqual(south.metrics)
  await reopenView(page)
  await expect(activePreset).toHaveText('未命名筛选')
  await expect(remainingPresets).toHaveCount(0)
  await expect(periodFilter).toHaveValue('30')
  await expect(regionFilter).toHaveValue('华南')
  const afterActiveDelete = await readMetrics(dashboard, southKpis)
  expect(afterActiveDelete).toEqual(south.metrics)

  expect(browserErrors).toEqual({ console: [], page: [], http5xx: [] })
  await writeEvidence('views.json', { east, south, restored, afterDelete, afterActiveDelete, browserErrors })
})

test('筛选预设中的失效业务选项会指出具体内容并可从现有控件修复', async ({ page }) => {
  const browserErrors = monitorBrowser(page)
  const csv = await readFile(salesCsvPath, 'utf8')
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  const csvInput = page.getByTestId('csv-file-input')
  await csvInput.setInputFiles({
    name: basename(salesCsvPath),
    mimeType: 'text/csv',
    buffer: Buffer.from(csv.replaceAll('华东', '华中'))
  })
  await configureView(page, '华中')

  const dashboard = page.getByTestId('dashboard-views')
  const presetName = '旧区域筛选'
  await savePreset(dashboard, presetName)

  await csvInput.setInputFiles(salesCsvPath)
  const regionFilter = page.getByTestId('monthly-target-region')
  await expect(regionFilter.locator('option[value="华中"]')).toHaveCount(0)
  await expect(regionFilter.locator('option[value="华东"]')).toHaveCount(1)
  await expect(regionFilter).toHaveValue('')
  await dashboard.getByRole('button', { name: `应用筛选预设：${presetName}` }).click()

  const warning = page.getByTestId('dashboard-filter-preset-invalid')
  await expect(warning).toBeVisible()
  await expect(warning).toHaveRole('alert')
  await expect(warning).toContainText('地区')
  await expect(warning).toContainText('华中')
  await expect(warning).toContainText('失效')
  await expect(dashboard.getByTestId('dashboard-filter-preset-active')).toHaveText('未命名筛选')
  const warningText = await warning.innerText()
  const workspace = page.getByTestId('csv-dashboard')
  await screenshot(workspace, 'invalid-warning.png')

  await regionFilter.selectOption('华东')
  await expect(regionFilter).toHaveValue('华东')
  await expect(warning).toBeHidden()
  await expect(dashboard.getByTestId('dashboard-filter-preset-active')).toHaveText('未命名筛选')
  const repaired = {
    region: await regionFilter.inputValue(),
    metrics: await readMetrics(dashboard, { 销售额: '650', 订单数: '10' })
  }
  await screenshot(workspace, 'invalid-repaired.png')

  expect(browserErrors).toEqual({ console: [], page: [], http5xx: [] })
  await writeEvidence('invalid-preset.json', { presetName, warning: warningText, repaired, browserErrors })
})

test('CSV 字段变化后排除失效日期、维度与指标且不会将月度目标移给其他指标', async ({ page }) => {
  const browserErrors = monitorBrowser(page)
  const csv = await readFile(salesCsvPath, 'utf8')
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  const csvInput = page.getByTestId('csv-file-input')
  await csvInput.setInputFiles(salesCsvPath)
  await configureView(page, '华东')
  await page.getByTestId('monthly-target-metric').selectOption('订单数')
  await page.getByTestId('monthly-target-month').fill('2026-03')
  await page.getByTestId('monthly-target-value').fill('99')
  await page.getByTestId('monthly-target-save').click()

  const dashboard = page.getByTestId('dashboard-views')
  const presetName = '旧字段筛选'
  await savePreset(dashboard, presetName)
  await csvInput.setInputFiles({
    name: basename(salesCsvPath),
    mimeType: 'text/csv',
    buffer: Buffer.from(csv.replace('月份,地区,销售额,订单数', '日期,渠道,销售额,客单数'))
  })
  await dashboard.getByRole('button', { name: `应用筛选预设：${presetName}` }).click()

  const warning = page.getByTestId('dashboard-filter-preset-invalid')
  await expect(warning).toBeVisible()
  await expect(warning).toContainText('月份')
  await expect(warning).toContainText('地区')
  await expect(warning).toContainText('订单数')
  await expect(page.getByTestId('csv-date-column')).toHaveValue('日期')
  await expect(page.getByTestId('monthly-target-dimension')).toHaveValue('渠道')
  await expect(page.getByTestId('monthly-target-region')).toHaveValue('')
  await expect(page.getByTestId('csv-measure-销售额')).toBeChecked()
  await expect(page.getByTestId('csv-measure-订单数')).toHaveCount(0)
  await expect(page.getByTestId('csv-measure-客单数')).not.toBeChecked()
  await expect(page.getByTestId('monthly-target-metric')).toHaveValue('销售额')
  await expect(page.getByTestId('monthly-target-value')).toHaveValue('')
  await expect(dashboard.getByTestId('view-card-kpi-订单数')).toHaveCount(0)
  await expect(dashboard.getByTestId('dashboard-filter-preset-active')).toHaveText('未命名筛选')
  const warningText = await warning.innerText()
  const workspace = page.getByTestId('csv-dashboard')
  await readMetrics(dashboard, { 销售额: '1,250' })
  await screenshot(workspace, 'invalid-schema-warning.png')

  await page.getByTestId('csv-measure-客单数').check()
  await expect(warning).toBeHidden()
  const repaired = await readMetrics(dashboard, { 销售额: '1,250', 客单数: '19' })
  await screenshot(workspace, 'invalid-schema-repaired.png')

  expect(browserErrors).toEqual({ console: [], page: [], http5xx: [] })
  await writeEvidence('invalid-schema-preset.json', { presetName, warning: warningText, repaired, browserErrors })
})
