import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, expect } from '@playwright/test'

const workspace = fileURLToPath(new URL('../', import.meta.url))
const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  ? resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR)
  : resolve(tmpdir(), 'metricdeck-offline-analysis-snapshot')
const dashboardTitle = `中文收入 & <离线> "双引号" '单引号' <script>window.__metricdeckSnapshotExecuted=true</script>`
const revenueLabel = `季度收入 & <img src=x onerror="window.__metricdeckSnapshotExecuted=true"> "双引号" '单引号'`
const scenarios = [
  {
    name: 'november', start: '2026-11-01', end: '2026-11-30',
    previousStart: '2026-10-01', previousEnd: '2026-10-31',
    revenue: ['360,000 $', '280,000 $', '+80,000 $', '+28.57%']
  },
  {
    name: 'december', start: '2026-12-01', end: '2026-12-14',
    previousStart: '2026-11-17', previousEnd: '2026-11-30',
    revenue: ['80,000 $', '360,000 $', '−280,000 $', '−77.78%']
  }
]
const valueTestIds = ['current-value', 'previous-value', 'difference', 'percent-change']
const runtimeErrors = []
const browserLog = []
const requests = []
const previewOutput = []
const buildOutput = []
const snapshots = []
let browser
let context
let server
let failure
let baseUrl = ''
let offline = false
let browserExecutablePath = ''
let browserVersion = ''

await mkdir(artifactDirectory, { recursive: true })

try {
  await buildProduction()
  const port = await reservePort()
  baseUrl = `http://127.0.0.1:${port}`
  server = startPreview(port)
  await waitForServer(baseUrl, server)
  browserExecutablePath = process.env.METRICDECK_CHROMIUM_PATH
    ? resolve(workspace, process.env.METRICDECK_CHROMIUM_PATH)
    : chromium.executablePath()
  try {
    await access(browserExecutablePath, constants.X_OK)
  } catch {
    throw new Error(`找不到已有 Chromium：${browserExecutablePath}。请设置 METRICDECK_CHROMIUM_PATH 或 PLAYWRIGHT_BROWSERS_PATH；此烟测不会下载浏览器。`)
  }
  browser = await chromium.launch({ headless: true, executablePath: browserExecutablePath })
  browserVersion = browser.version()
  context = await browser.newContext({
    acceptDownloads: true, viewport: { width: 1600, height: 1000 }, serviceWorkers: 'block'
  })
  monitorContext(context)
  const page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await page.goto(baseUrl, { waitUntil: 'load', timeout: 90_000 })
  await page.getByTestId('scenario-revenue-example').click()
  await expect(page.getByTestId('scenario-revenue-example')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('dashboard-period-comparison-toggle').click()
  const comparison = page.getByTestId('dashboard-period-comparison')
  await expect(comparison).toBeVisible()

  await page.getByTestId('open-studio-btn').click()
  const editor = page.getByTestId('json-editor-textarea')
  await expect(editor).toBeVisible()
  const dataset = JSON.parse(await editor.inputValue())
  assert.equal(dataset.id, 'revenue-example', '必须通过收入预设得到已脱敏样例。')
  const revenueMetric = dataset.kpis.find(metric => metric.id === 'metric-revenue')
  assert.ok(revenueMetric, '收入预设应包含收入指标。')
  dataset.title = dashboardTitle
  revenueMetric.label = revenueLabel
  await editor.fill(JSON.stringify(dataset, null, 2))
  await expect(page.getByTestId('json-validation-status')).toContainText('结构有效')
  await page.getByTestId('apply-json-btn').click()
  await expect(page.getByTestId('live-studio-drawer')).not.toBeVisible()
  await expect(page.locator('.deck-main-title')).toHaveText(dashboardTitle)
  await expect(comparison.getByTestId('dashboard-period-comparison-metric-metric-revenue').locator('h3')).toHaveText(revenueLabel)

  for (const scenario of scenarios) {
    await comparison.getByTestId('dashboard-period-current-start').fill(scenario.start)
    await comparison.getByTestId('dashboard-period-current-end').fill(scenario.end)
    for (const [testId, value] of [
      ['dashboard-period-current-start', scenario.start], ['dashboard-period-current-end', scenario.end],
      ['dashboard-period-previous-start', scenario.previousStart], ['dashboard-period-previous-end', scenario.previousEnd]
    ]) await expect(comparison.getByTestId(testId)).toHaveValue(value)
    await expect(page.getByTestId('derived-date-start')).toHaveValue(scenario.start)
    await expect(page.getByTestId('derived-date-end')).toHaveValue(scenario.end)
    const revenueRow = comparison.getByTestId('dashboard-period-comparison-metric-metric-revenue')
    for (const [index, testId] of valueTestIds.entries()) {
      await expect(revenueRow.getByTestId(testId)).toHaveText(scenario.revenue[index])
    }
    const metricRows = comparison.locator('article[data-testid^="dashboard-period-comparison-metric-"]')
    await expect(metricRows).toHaveCount(dataset.kpis.length)
    assert.equal(await page.getByTestId('trend-reset-focus').count(), 0, '烟测应保留默认趋势指标聚焦状态。')
    assert.equal(await page.locator('.business-event-location').count(), 0, '烟测不应定位业务事件。')
    const captured = {
      name: scenario.name,
      expectedRevenue: scenario.revenue,
      title: await page.locator('.deck-main-title').innerText(),
      filters: [{
        label: await page.getByTestId('derived-date-filter').locator(':scope > span').innerText(),
        value: `${await page.getByTestId('derived-date-start').inputValue()} 至 ${await page.getByTestId('derived-date-end').inputValue()}`
      }, {
        label: '趋势聚焦指标（仅影响趋势，不限制周期对比指标）',
        value: '默认趋势指标'
      }, {
        label: '趋势业务事件（仅影响趋势，不限制周期对比指标）',
        value: '未定位业务事件'
      }],
      currentRange: `${await comparison.getByTestId('dashboard-period-current-start').inputValue()} 至 ${await comparison.getByTestId('dashboard-period-current-end').inputValue()}`,
      previousRange: `${await comparison.getByTestId('dashboard-period-previous-start').inputValue()} 至 ${await comparison.getByTestId('dashboard-period-previous-end').inputValue()}`,
      metrics: []
    }
    for (const row of await metricRows.all()) {
      captured.metrics.push({
        label: text(await row.locator('h3').innerText()),
        description: text(await row.locator('.dashboard-period-comparison__metric-heading p').innerText()),
        values: await Promise.all(valueTestIds.map(async testId => text(await row.getByTestId(testId).innerText()))),
        notes: (await row.locator('.dashboard-period-comparison__details p').allInnerTexts()).map(text)
      })
    }
    const exportButton = page.getByTestId('dashboard-analysis-snapshot-export')
    await expect(exportButton).toBeVisible()
    await expect(exportButton).toBeEnabled()
    const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
    captured.suggestedFilename = download.suggestedFilename()
    assert.match(captured.suggestedFilename, /\.html$/iu)
    captured.htmlPath = resolve(artifactDirectory, `analysis-${scenario.name}.html`)
    snapshots.push(captured)
    await download.saveAs(captured.htmlPath)
    assert.equal(await download.failure(), null, '浏览器下载失败。')
    captured.htmlBytes = (await stat(captured.htmlPath)).size
    assert.ok(captured.htmlBytes > 0, '下载文件不得为空。')
    const html = await readFile(captured.htmlPath, 'utf8')
    assert.match(html, /<meta\s+charset=["']utf-8["']/iu)
    assert.ok(html.includes('&lt;script&gt;window.__metricdeckSnapshotExecuted=true&lt;/script&gt;'))
    assert.ok(html.includes('&lt;img src=x onerror=&quot;window.__metricdeckSnapshotExecuted=true&quot;&gt;'))
    assert.doesNotMatch(html, /<(?:script|img|iframe|object|embed)\b/iu)
    captured.dashboardScreenshot = resolve(artifactDirectory, `dashboard-${scenario.name}.png`)
    await page.screenshot({ path: captured.dashboardScreenshot, fullPage: true })
  }

  assert.notDeepEqual(snapshots[0].metrics[0].values, snapshots[1].metrics[0].values, '两次导出必须反映不同的筛选结果。')
  await context.setOffline(true)
  offline = true
  for (const snapshot of snapshots) {
    const offlinePage = await context.newPage()
    const fileUrl = pathToFileURL(snapshot.htmlPath).href
    const requestStart = requests.length
    await offlinePage.goto(fileUrl, { waitUntil: 'load', timeout: 30_000 })
    await expect(offlinePage.getByTestId('snapshot-dashboard-title')).toHaveText(snapshot.title)
    await expect(offlinePage.getByTestId('snapshot-current-range')).toHaveText(snapshot.currentRange)
    await expect(offlinePage.getByTestId('snapshot-previous-range')).toHaveText(snapshot.previousRange)
    const filters = offlinePage.getByTestId('snapshot-filter')
    snapshot.offlineFilters = []
    for (const filter of await filters.all()) {
      snapshot.offlineFilters.push({ label: text(await filter.locator('dt').innerText()), value: text(await filter.locator('dd').innerText()) })
    }
    assert.deepEqual(snapshot.offlineFilters, snapshot.filters, `${snapshot.name}：筛选条件必须逐项保留。`)
    const metricRows = offlinePage.getByTestId('snapshot-metric')
    await expect(metricRows).toHaveCount(snapshot.metrics.length)
    snapshot.offlineMetrics = []
    for (const [index, metric] of snapshot.metrics.entries()) {
      const row = metricRows.nth(index)
      const actual = {
        label: text(await row.locator('h2').innerText()),
        description: text(await row.locator('.description').innerText()),
        values: await Promise.all(valueTestIds.map(async testId => text(await row.getByTestId(testId).innerText()))),
        notes: (await row.locator('.notes p').allInnerTexts()).map(text)
      }
      snapshot.offlineMetrics.push(actual)
      assert.deepEqual(actual, metric, `${snapshot.name}：第 ${index + 1} 个指标的名称、口径、四项格式化结果及全部备注必须与页面一致。`)
    }
    const generatedAt = offlinePage.getByTestId('snapshot-generated-at')
    await expect(generatedAt).toBeVisible()
    snapshot.generatedAt = text(await generatedAt.innerText())
    assert.match(snapshot.generatedAt, /2026[^\d]+12[^\d]+14/u, '生成时间应使用固定的浏览器日期。')
    await expect(offlinePage.locator('.notice')).toBeVisible()
    await expect(offlinePage.locator('.notice')).toContainText('不会自动更新')
    await expect(offlinePage.locator('body')).toContainText('离线分析快照')
    await expect(offlinePage.locator('body')).toContainText('中文收入')
    await expect(offlinePage.locator('meta[charset]')).toHaveAttribute('charset', 'utf-8')
    await expect(offlinePage.locator('html')).toHaveAttribute('lang', 'zh-CN')
    await expect(offlinePage.locator('script, iframe, object, embed, img, link, [src], [srcset], [onerror], [onload]')).toHaveCount(0)
    assert.equal(await offlinePage.evaluate(() => window.__metricdeckSnapshotExecuted === true), false, '名称中的脚本不得执行。')
    snapshot.offlineScreenshot = resolve(artifactDirectory, `offline-${snapshot.name}.png`)
    await offlinePage.screenshot({ path: snapshot.offlineScreenshot, fullPage: true })
    snapshot.offlineRequests = requests.slice(requestStart)
    assert.ok(snapshot.offlineRequests.every(request => request.url === fileUrl && request.navigation), '离线 HTML 不得发起任何附加资源请求。')
    await offlinePage.close()
  }
  assert.deepEqual(runtimeErrors, [], `浏览器出现运行错误：\n${runtimeErrors.join('\n')}`)
  assert.ok(requests.filter(request => !request.offline).every(request => new URL(request.url).origin === baseUrl), '主页面不得请求外部服务。')
} catch (error) {
  failure = error
  for (const [index, page] of (context?.pages() ?? []).entries()) {
    try {
      await page.screenshot({ path: resolve(artifactDirectory, `failure-${index + 1}.png`), fullPage: true, timeout: 10_000 })
    } catch (screenshotError) {
      record('failure.screenshot', { message: screenshotError.message })
    }
  }
} finally {
  for (const cleanup of [() => context?.close(), () => browser?.close(), () => stopPreview(server)]) {
    try {
      await cleanup()
    } catch (error) {
      failure ??= error
      record('cleanup.error', { message: error.message })
    }
  }
  if (runtimeErrors.length) failure ??= new Error(runtimeErrors.join('\n'))
  await writeFile(resolve(artifactDirectory, 'result.json'), `${JSON.stringify({
    status: failure ? 'failed' : 'passed', failure: failure ? String(failure.stack ?? failure) : null,
    browser: { executablePath: browserExecutablePath, version: browserVersion, node: process.version },
    baseUrl, fixedBrowserTime: '2026-12-14T12:00:00Z', snapshots, requests, runtimeErrors
  }, null, 2)}\n`)
  await writeFile(resolve(artifactDirectory, 'browser.log'), [
    `Result: ${failure ? 'failed' : 'passed'}`,
    ...(failure ? [`Failure: ${failure.stack ?? failure}`] : []),
    `Chromium: ${browserExecutablePath} (${browserVersion})`,
    'Production build:', buildOutput.join(''),
    'Vite preview:', previewOutput.join(''),
    'Browser events:', ...browserLog,
    'Runtime errors:', ...(runtimeErrors.length ? runtimeErrors : ['none'])
  ].join('\n') + '\n')
  console.log(`[烟测] 离线分析 HTML、页面截图、完整日志和结果：${artifactDirectory}`)
}

if (failure) {
  console.error(failure)
  process.exitCode = 1
} else {
  console.log('[烟测] 两组筛选、全部指标/备注、特殊名称转义、断网 file:// 阅读及零外部资源请求通过。')
}

function text(value) {
  return value.replace(/\s+/gu, ' ').replace(/([，。；：]) /gu, '$1').trim()
}

function record(event, details) {
  browserLog.push(JSON.stringify({ time: new Date().toISOString(), event, ...details }))
}

async function buildProduction() {
  const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
    cwd: workspace, stdio: ['ignore', 'pipe', 'pipe']
  })
  child.stdout.on('data', chunk => buildOutput.push(chunk.toString()))
  child.stderr.on('data', chunk => buildOutput.push(chunk.toString()))
  const [code, signal] = await once(child, 'close')
  assert.equal(code, 0, `生产构建失败 (${signal ?? code})：\n${buildOutput.join('')}`)
  await access(resolve(workspace, 'dist/index.html'), constants.R_OK)
}

async function reservePort() {
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object', '无法预留预览端口。')
  await new Promise((resolveClose, reject) => reservation.close(error => error ? reject(error) : resolveClose()))
  return address.port
}

function startPreview(port) {
  const child = spawn(process.execPath, [
    resolve(workspace, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'
  ], { cwd: workspace, stdio: ['ignore', 'pipe', 'pipe'] })
  child.on('error', error => { child.spawnError = error })
  child.stdout.on('data', chunk => previewOutput.push(chunk.toString()))
  child.stderr.on('data', chunk => previewOutput.push(chunk.toString()))
  record('preview.start', { url: baseUrl })
  return child
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (child.spawnError) throw child.spawnError
    assert.ok(child.exitCode === null && child.signalCode === null, `预览服务器提前退出：${previewOutput.join('')}`)
    try {
      const response = await fetch(url)
      assert.ok(response.status < 500, `预览服务器返回 HTTP ${response.status}`)
      if (response.ok) return
    } catch (error) {
      if (error instanceof assert.AssertionError) throw error
    }
    await delay(250)
  }
  throw new Error(`预览服务器未能在 30 秒内启动：${url}\n${previewOutput.join('')}`)
}

async function stopPreview(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit').then(() => true)
  child.kill('SIGTERM')
  if (!await Promise.race([exited, delay(2_000).then(() => false)])) {
    child.kill('SIGKILL')
    await exited
  }
}

function monitorContext(browserContext) {
  browserContext.on('request', request => {
    const entry = { url: request.url(), method: request.method(), type: request.resourceType(), navigation: request.isNavigationRequest(), offline }
    requests.push(entry)
    record('request', entry)
  })
  browserContext.on('response', response => {
    record('response', { url: response.url(), status: response.status() })
    if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()} ${response.url()}`)
  })
  browserContext.on('requestfailed', request => {
    const message = `${request.method()} ${request.url()}: ${request.failure()?.errorText ?? 'unknown'}`
    record('requestfailed', { message })
    runtimeErrors.push(message)
  })
  browserContext.on('page', page => {
    page.on('console', message => {
      record('console', { page: page.url(), level: message.type(), text: message.text(), location: message.location() })
      if (message.type() === 'error') runtimeErrors.push(`console.error ${page.url()}: ${message.text()}`)
    })
    page.on('pageerror', error => {
      record('pageerror', { page: page.url(), message: error.message, stack: error.stack })
      runtimeErrors.push(`pageerror ${page.url()}: ${error.message}`)
    })
    page.on('framenavigated', frame => record('navigation', { url: frame.url(), mainFrame: frame === page.mainFrame() }))
    page.on('dialog', dialog => {
      runtimeErrors.push(`非预期对话框：${dialog.message()}`)
      void dialog.dismiss()
    })
  })
}
