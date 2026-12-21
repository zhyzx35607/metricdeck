import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { constants } from 'node:fs'
import { access, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = process.cwd()
const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  ? resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR)
  : await mkdtemp(join(tmpdir(), 'metricdeck-saved-views-smoke-'))
await mkdir(artifactDirectory, { recursive: true })
const storageKey = 'metricdeck.dashboard-views.v1'
const runtimeErrors = []
const serverOutput = []
const contexts = []
const east = {
  name: '华东 · 90 天销售', period: '90', region: '华东', start: '2025-12-02',
  measures: ['销售额'], values: ['650'], previous: ['无数据'],
  rows: [['2026-01', '100', '华东'], ['2026-01', '300', '华东'], ['2026-02', '200', '华东'], ['2026-03', '0', '华东'], ['2026-03', '50', '华东']]
}
const south = {
  name: '华南 · 30 天销售与订单', period: '30', region: '华南', start: '2026-01-31',
  measures: ['销售额', '订单数'], values: ['150', '2'], previous: ['0', '1'],
  rows: [['2026-03', '150', '2', '华南']]
}
let browser
let server
let sourcePage

try {
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = startVite(port)
  await waitForServer(baseUrl, server)
  browser = await launchBrowser()
  const sourceContext = await newContext()
  await sourceContext.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl })
  sourcePage = await sourceContext.newPage()
  await sourcePage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  await sourcePage.getByTestId('csv-scorecards-open').click()
  await sourcePage.getByTestId('csv-file-input').setInputFiles(resolve(workspace, 'public/examples/region-month-sales.csv'))
  await expect(sourcePage.getByTestId('csv-file-name')).toContainText('region-month-sales.csv')
  await sourcePage.getByTestId('csv-date-column').selectOption('月份')
  await sourcePage.getByTestId('csv-measure-销售额').check()
  await sourcePage.getByTestId('csv-measure-订单数').uncheck()
  await sourcePage.getByTestId('csv-period').selectOption(east.period)
  await sourcePage.getByTestId('monthly-target-dimension').selectOption('地区')
  await sourcePage.getByTestId('monthly-target-region').selectOption(east.region)
  await expect(sourcePage.getByTestId('dashboard-views')).toHaveCount(0)
  await expect(sourcePage.getByTestId('csv-kpi-销售额')).toBeVisible()
  await expect(sourcePage.getByTestId('csv-kpi-销售额').locator('.metric-value')).toHaveText('650')
  await sourcePage.reload({ waitUntil: 'domcontentloaded' })
  await sourcePage.getByTestId('csv-scorecards-open').click()
  await assertFilters(sourcePage, east)
  await expect(sourcePage.getByTestId('dashboard-views')).toHaveCount(0)
  await expect(sourcePage.getByTestId('csv-kpi-销售额').locator('.metric-value')).toHaveText('650')
  assert.equal(await sourcePage.evaluate(() => localStorage.getItem('metricdeck.dashboard-views.active.v1')), null)
  await sourcePage.screenshot({ path: join(artifactDirectory, 'no-saved-view-after-reload.png'), fullPage: true })
  await sourcePage.getByTestId('dashboard-view-open').click()
  await expect(sourcePage.getByTestId('dashboard-views').locator('h2')).toHaveText('仪表盘画布')
  await expect(sourcePage.locator('.saved-view')).toHaveCount(0)
  await saveView(sourcePage, east.name)
  const eastPaths = await assertView(sourcePage.getByTestId('dashboard-views'), east)

  await saveView(sourcePage, south.name)
  await sourcePage.getByTestId('csv-period').selectOption(south.period)
  await sourcePage.getByTestId('monthly-target-region').selectOption(south.region)
  await sourcePage.getByTestId('csv-measure-订单数').check()
  const southPaths = await assertView(sourcePage.getByTestId('dashboard-views'), south)
  assert.notEqual(southPaths[0], eastPaths[0], '切换地区和日期范围后，销售趋势应同步变化。')
  await assertStoredViews(sourcePage, [south, east])
  const initialIds = await sourcePage.evaluate(key => JSON.parse(localStorage.getItem(key)).map(view => view.id), storageKey)
  assert.equal(new Set(initialIds).size, 2, '两个命名视图应具有独立标识。')

  assert.deepEqual(await reopenViews(sourcePage, [south, east], south, 'south-restored-after-reload.csv'), southPaths)
  await selectView(sourcePage, east)
  assert.deepEqual(await assertView(sourcePage.getByTestId('dashboard-views'), east), eastPaths)
  await downloadDetails(sourcePage, east, 'east-filtered-details.csv')
  await selectView(sourcePage, south)
  assert.deepEqual(await assertView(sourcePage.getByTestId('dashboard-views'), south), southPaths)
  await downloadDetails(sourcePage, south, 'south-filtered-details.csv')

  await sourcePage.getByRole('button', { name: `重命名 ${south.name}`, exact: true }).click()
  await sourcePage.getByRole('textbox', { name: `${south.name} 的新名称`, exact: true }).fill('华南 · 月度复盘')
  await sourcePage.getByRole('button', { name: '保存名称', exact: true }).click()
  const renamedSouth = { ...south, name: '华南 · 月度复盘' }
  await expect(savedView(sourcePage, south.name)).toHaveCount(0)
  await expect(savedView(sourcePage, renamedSouth.name)).toBeVisible()
  await assertStoredViews(sourcePage, [renamedSouth, east])

  await sourcePage.getByTestId('dashboard-view-share').click()
  const shareInput = sourcePage.getByTestId('dashboard-view-share-url')
  await expect(shareInput).toBeVisible()
  await sourcePage.getByRole('button', { name: '复制链接', exact: true }).click()
  const sharedUrl = await sourcePage.evaluate(() => navigator.clipboard.readText())
  assert.equal(sharedUrl, await shareInput.inputValue(), '剪贴板应包含实际生成的只读分享地址。')
  const parsedUrl = new URL(sharedUrl)
  assert.equal(parsedUrl.origin, baseUrl)
  assert.ok(parsedUrl.hash.startsWith('#dashboard-view='))
  const recipientContext = await newContext()
  const recipientPage = await recipientContext.newPage()
  await recipientPage.goto(sharedUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  const sharedDashboard = recipientPage.getByTestId('shared-dashboard-view')
  await expect(sharedDashboard).toBeVisible()
  await expect(recipientPage.getByRole('heading', { name: renamedSouth.name, exact: true }).first()).toBeVisible()
  assert.deepEqual(await assertView(sharedDashboard, renamedSouth, { shared: true }), southPaths)
  await expect(sharedDashboard.locator('.view-manager,.save-view-form,.saved-view-tools,.rename-form,[draggable="true"]')).toHaveCount(0)
  assert.equal(await recipientPage.evaluate(key => localStorage.getItem(key), storageKey), null, '接收者不应依赖来源设备的已保存视图。')
  await recipientPage.reload({ waitUntil: 'domcontentloaded' })
  assert.deepEqual(await assertView(recipientPage.getByTestId('shared-dashboard-view'), renamedSouth, { shared: true }), southPaths)
  await recipientPage.screenshot({ path: join(artifactDirectory, 'clipboard-link-restored.png'), fullPage: true })

  await sourcePage.getByRole('button', { name: `删除 ${east.name}`, exact: true }).click()
  await expect(savedView(sourcePage, east.name)).toHaveCount(0)
  await assertStoredViews(sourcePage, [renamedSouth])
  assert.deepEqual(await reopenViews(sourcePage, [renamedSouth], renamedSouth, 'renamed-south-restored-after-reload.csv'), southPaths)
  await expect(sourcePage.locator('.saved-view')).toHaveCount(1)
  await selectView(sourcePage, renamedSouth)
  assert.deepEqual(await assertView(sourcePage.getByTestId('dashboard-views'), renamedSouth), southPaths)
  assert.deepEqual(await sourcePage.evaluate(key => JSON.parse(localStorage.getItem(key)).map(view => view.id), storageKey), [initialIds[0]], '重命名和重新加载不应更改视图标识。')
  await sourcePage.screenshot({ path: join(artifactDirectory, 'saved-view-restored.png'), fullPage: true })
  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  await writeFile(join(artifactDirectory, 'browser-result.json'), `${JSON.stringify({
    status: 'passed',
    noSavedView: { beforeReload: 'CSV scorecards, no canvas', afterReload: 'CSV scorecards, no canvas', activeView: null },
    east: { ...east, chartPaths: eastPaths },
    south: { ...renamedSouth, chartPaths: southPaths },
    checks: ['save', 'rename', 'delete', 'reload active view', 'switch views', 'clipboard link in fresh context', 'reload shared link', 'exact CSV contents'],
    runtimeErrors
  }, null, 2)}\n`)
  console.log('[smoke] No saved view: CSV scorecards remain the default before and after reload; the canvas only opens on request.')
  console.log('[smoke] Saved named views passed: persisted independent metric/date/dimension filters, reloaded, switched, renamed, and deleted.')
  console.log('[smoke] Clipboard share restored read-only in a fresh context; KPI/current-previous comparisons, chart paths, and every filtered CSV row match.')
  console.log(`[smoke] Browser console/page errors and HTTP 5xx: none. Artifacts: ${artifactDirectory}`)
} catch (error) {
  if (sourcePage && !sourcePage.isClosed()) await sourcePage.screenshot({ path: join(artifactDirectory, 'failure.png'), fullPage: true }).catch(() => {})
  console.error(`[smoke] Saved-views smoke failed. Artifacts: ${artifactDirectory}`)
  throw error
} finally {
  try {
    await Promise.all(contexts.map(context => context.close()))
  } finally {
    try {
      await browser?.close()
    } finally {
      await stopVite(server)
    }
  }
}

function savedView(page, name) {
  return page.locator('.saved-view').filter({ has: page.locator('.saved-view-select span', { hasText: name }) })
}

async function saveView(page, name) {
  await page.getByTestId('dashboard-view-name').fill(name)
  await page.getByTestId('dashboard-view-save').click()
  await expect(savedView(page, name).locator('.saved-view-select')).toHaveAttribute('aria-pressed', 'true')
}

async function reopenViews(page, views, activeView, archiveName) {
  await page.reload({ waitUntil: 'domcontentloaded' })
  await page.getByTestId('csv-scorecards-open').click()
  await expect(page.getByTestId('csv-file-name')).toContainText('region-month-sales.csv')
  await assertFilters(page, activeView)
  await expect(page.getByTestId('dashboard-views')).toHaveCount(0)
  await page.getByTestId('dashboard-view-open').click()
  await assertStoredViews(page, views)
  await expect(savedView(page, activeView.name).locator('.saved-view-select')).toHaveAttribute('aria-pressed', 'true')
  const paths = await assertView(page.getByTestId('dashboard-views'), activeView)
  await downloadDetails(page, activeView, archiveName)
  return paths
}

async function selectView(page, view) {
  const button = savedView(page, view.name).locator('.saved-view-select')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await assertFilters(page, view)
}

async function assertFilters(page, view) {
  await expect(page.getByTestId('csv-date-column')).toHaveValue('月份')
  await expect(page.getByTestId('csv-period')).toHaveValue(view.period)
  await expect(page.getByTestId('monthly-target-dimension')).toHaveValue('地区')
  await expect(page.getByTestId('monthly-target-region')).toHaveValue(view.region)
  for (const measure of ['销售额', '订单数']) {
    await expect(page.getByTestId(`csv-measure-${measure}`)).toBeChecked({ checked: view.measures.includes(measure) })
  }
}

async function assertView(dashboard, view, { shared = false } = {}) {
  const dateRange = shared ? '' : `（${view.start} 至 2026-03-01）`
  await expect(dashboard.getByTestId('dashboard-filter-summary')).toHaveText(`月份 · 最近 ${view.period} 天${dateRange} · 地区：${view.region} · 求和`)
  await expect(dashboard.locator('[data-testid^="view-card-kpi-"]')).toHaveCount(view.measures.length)
  await expect(dashboard.locator('[data-testid^="view-card-chart-"]')).toHaveCount(view.measures.length)
  const paths = []
  for (const [index, measure] of view.measures.entries()) {
    const card = dashboard.getByTestId(`view-card-kpi-${measure}`)
    await expect(card.locator('h3')).toHaveText(measure)
    await expect(card.locator('.metric-value')).toHaveText(view.values[index])
    await expect(card.locator('.metric-comparison strong')).toHaveText(view.previous[index])
    await expect(card.locator('.metric-comparison span')).toContainText(`对比 ${view.period} 天`)
    if (measure === '订单数') {
      await expect(card.locator('.metric-change')).toHaveText('+100.0% 对比上一期间')
      await expect(card.locator('.metric-comparison span')).toHaveText('对比 30 天 · 2026年1月1日 至 2026年1月30日')
    }
    const chart = dashboard.getByTestId(`view-card-chart-${measure}`)
    await expect(chart.locator('h3')).toHaveText(measure)
    await expect(chart.locator('.chart-eyebrow')).toHaveText(`趋势 · ${view.period} 天`)
    await expect(chart.locator('.chart-series')).toHaveAttribute('d', /^M/)
    paths.push(await chart.locator('.chart-series').getAttribute('d'))
  }
  return paths
}

async function assertStoredViews(page, views) {
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]').map(view => ({
    name: view.name, period: String(view.filters.period), measures: view.filters.selectedMeasures,
    date: view.filters.dateColumn, dimension: view.filters.dimensionColumn, region: view.filters.dimensionValue
  })), storageKey)).toEqual(views.map(view => ({ name: view.name, period: view.period, measures: view.measures, date: '月份', dimension: '地区', region: view.region })))
}

async function downloadDetails(page, view, archiveName) {
  await page.getByTestId('dashboard-view-open').click()
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByTestId('csv-export-filtered-details').click()])
  assert.equal(download.suggestedFilename(), 'region-month-sales-filtered-details.csv')
  const downloadPath = join(artifactDirectory, archiveName)
  await download.saveAs(downloadPath)
  const headers = ['日期（月份）', ...view.measures.map(measure => `指标值（${measure}）`), '业务维度（地区）']
  assert.equal(await readFile(downloadPath, 'utf8'), `\uFEFF${[headers, ...view.rows].map(row => row.join(',')).join('\r\n')}`, `${view.name} 导出应精确包含所有筛选行及所选指标，不应混入其他地区或日期。`)
  await expect(page.getByTestId('csv-export-filtered-details-status')).toHaveText(`已下载 ${view.rows.length} 行筛选明细（${view.start} 至 2026-03-01）。`)
  await page.getByTestId('dashboard-view-open').click()
}

async function newContext() {
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1600, height: 1000 } })
  contexts.push(context)
  context.on('page', page => {
    page.on('console', message => {
      if (message.type() === 'error') runtimeErrors.push(`console.error ${page.url()}: ${message.text()}`)
    })
    page.on('pageerror', error => runtimeErrors.push(`pageerror ${page.url()}: ${error.message}`))
    page.on('response', response => {
      if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()} ${response.url()}`)
    })
  })
  return context
}

async function reservePort() {
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object', '无法预留 Vite 端口。')
  await new Promise((resolvePort, reject) => reservation.close(error => error ? reject(error) : resolvePort()))
  return address.port
}

function startVite(port) {
  const child = spawn(process.execPath, [resolve(workspace, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: workspace, stdio: ['ignore', 'pipe', 'pipe'] })
  child.on('error', error => { child.spawnError = error })
  child.stdout.on('data', chunk => serverOutput.push(chunk.toString()))
  child.stderr.on('data', chunk => serverOutput.push(chunk.toString()))
  return child
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (child.spawnError) throw child.spawnError
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Vite 提前退出：${serverOutput.join('').slice(-2_000)}`)
    try {
      const response = await fetch(url)
      if (response.status >= 500) throw new Error(`Vite 返回 HTTP ${response.status}：${url}`)
      if (response.ok) return
    } catch (error) {
      if (error.message.startsWith('Vite 返回')) throw error
    }
    await delay(250)
  }
  throw new Error(`Vite 未能在 30 秒内启动：${url}\n${serverOutput.join('').slice(-2_000)}`)
}

async function launchBrowser() {
  const executablePath = process.env.METRICDECK_CHROMIUM_PATH ? resolve(workspace, process.env.METRICDECK_CHROMIUM_PATH) : chromium.executablePath()
  try {
    await access(executablePath, constants.X_OK)
  } catch {
    throw new Error(`找不到可执行 Chromium：${executablePath}。请设置 METRICDECK_CHROMIUM_PATH，或运行 npx playwright install chromium；此烟测不会自动下载浏览器。`)
  }
  return chromium.launch({ headless: true, executablePath })
}

async function stopVite(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  if (!await Promise.race([exited.then(() => true), delay(2_000).then(() => false)])) {
    child.kill('SIGKILL')
    await exited
  }
}
