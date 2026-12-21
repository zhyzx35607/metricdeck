import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium, expect } from '@playwright/test'

const workspace = fileURLToPath(new URL('../', import.meta.url))
const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  ? resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR)
  : await mkdtemp(join(tmpdir(), 'metricdeck-current-ci-recovery-'))
const offlineArtifactDirectory = resolve(artifactDirectory, 'offline-snapshot')
const buildOutput = []
const previewOutput = []
const browserEvents = []
const runtimeErrors = []
let browser
let context
let server
let failure
let baseUrl = ''
let browserExecutablePath = ''
let browserVersion = ''
let sampleConfirmed = false
let result = {
  scenario: 'revenue-example',
  dateRange: { startDate: '2026-10-01', endDate: '2026-10-31' },
  dashboardKpis: [],
  observations: [],
  download: null
}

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
    acceptDownloads: true,
    serviceWorkers: 'block',
    viewport: { width: 1600, height: 1000 }
  })
  monitorContext(context)
  const page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T11:58:00Z') })
  await page.goto(baseUrl, { waitUntil: 'load', timeout: 90_000 })
  await page.clock.pauseAt(new Date('2026-12-14T12:00:00Z'))

  const scenarioButton = page.getByTestId('scenario-revenue-example')
  await scenarioButton.click()
  await expect(scenarioButton).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('open-studio-btn').click()
  const editor = page.getByTestId('json-editor-textarea')
  await expect(editor).toBeVisible()
  const dataset = JSON.parse(await editor.inputValue())
  assert.equal(dataset.id, 'revenue-example', '必须通过收入预设得到已脱敏样例。')
  sampleConfirmed = true
  await page.getByTestId('drawer-close-btn').click()
  await expect(page.getByTestId('live-studio-drawer')).not.toBeVisible()
  const dateStart = page.getByTestId('derived-date-start')
  const dateEnd = page.getByTestId('derived-date-end')
  await dateStart.fill(result.dateRange.startDate)
  await dateEnd.fill(result.dateRange.endDate)
  await expect(dateStart).toHaveValue(result.dateRange.startDate)
  await expect(dateEnd).toHaveValue(result.dateRange.endDate)

  const dashboardKpiExpectations = [
    { metricId: 'metric-revenue', expectedValue: '280,000' },
    { metricId: 'metric-orders', expectedValue: '3,050' },
    { metricId: 'metric-visitors', expectedValue: '33,333' },
    { metricId: 'metric-cost-per-order', expectedValue: '—' }
  ]
  await expect(page.getByTestId('kpi-ticker-card')).toHaveCount(dashboardKpiExpectations.length)
  for (const expectedKpi of dashboardKpiExpectations) {
    const card = page.locator(`[data-testid="kpi-ticker-card"][data-metric-id="${expectedKpi.metricId}"]`)
    await expect(card).toBeVisible()
  }
  await page.clock.runFor(600)
  result.dashboardKpis = await Promise.all(dashboardKpiExpectations.map(async expectedKpi => ({
    ...expectedKpi,
    actualValue: (await page.locator(`[data-testid="kpi-ticker-card"][data-metric-id="${expectedKpi.metricId}"]`)
      .getByTestId('kpi-display-value').innerText()).trim()
  })))
  assert.deepEqual(result.dashboardKpis, dashboardKpiExpectations.map(expectedKpi => ({
    ...expectedKpi, actualValue: expectedKpi.expectedValue
  })), '看板 KPI 采样应与收入预设在所选日期范围内的真实值一致。')
  result.dashboardScreenshot = resolve(artifactDirectory, 'revenue-dashboard-2026-10.png')
  await page.screenshot({ path: result.dashboardScreenshot, fullPage: true })

  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const dialog = page.getByTestId('metric-detail-dialog')
  await expect(dialog).toBeVisible()
  await expect(dialog.getByTestId('comparison-current-start')).toHaveValue(result.dateRange.startDate)
  await expect(dialog.getByTestId('comparison-current-end')).toHaveValue(result.dateRange.endDate)
  const observationRows = dialog.getByRole('region', { name: '指标观测历史' }).locator('tbody tr')
  await expect(observationRows.locator('td:first-child')).toHaveText(['2026-10-01', '2026-10-31'])
  await expect(observationRows.locator('td:last-child')).toHaveText(['0 $', '280,000 $'])
  result.observations = await observationRows.evaluateAll(rows => rows.map(row => ({
    date: row.querySelector('td:first-child')?.textContent?.trim() ?? '',
    displayValue: row.querySelector('td:last-child')?.textContent?.trim() ?? ''
  })))
  result.detailScreenshot = resolve(artifactDirectory, 'revenue-detail-2026-10.png')
  await page.screenshot({ path: result.detailScreenshot, fullPage: true })

  const exportButton = dialog.getByTestId('metric-detail-export-csv')
  await expect(exportButton).toBeEnabled()
  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  const filename = 'metricdeck-季度收入-2026-10-01_2026-10-31.csv'
  assert.equal(download.suggestedFilename(), filename, 'CSV 文件名应反映看板筛选范围。')
  const downloadPath = resolve(artifactDirectory, filename)
  await download.saveAs(downloadPath)
  assert.equal(await download.failure(), null, '浏览器下载失败。')

  const csvBytes = await readFile(downloadPath)
  const expectedCsv = Buffer.from([
    '\uFEFF日期,指标值',
    '2026-10-01,0',
    '2026-10-31,280000'
  ].join('\r\n'), 'utf8')
  assert.deepEqual(csvBytes, expectedCsv, '下载 CSV 应包含 UTF-8 BOM、CRLF 和全部日期范围内观测。')
  const csvRows = csvBytes.toString('utf8').slice(1).split('\r\n').slice(1).map(row => row.split(','))
  const normalizedObservations = result.observations.map(({ date, displayValue }) => [
    date,
    String(Number(displayValue.replace(/[^\d-]/gu, '')))
  ])
  assert.deepEqual(csvRows, normalizedObservations, '详情观测与下载 CSV 必须逐行一致。')
  const revenueKpi = result.dashboardKpis.find(({ metricId }) => metricId === 'metric-revenue')
  assert.ok(revenueKpi, '看板应显示收入 KPI。')
  assert.equal(Number(revenueKpi.actualValue.replaceAll(',', '')), Number(csvRows.at(-1)?.[1]), '看板收入 KPI 应与范围内最新详情观测和 CSV 一致。')
  result.download = { filename, path: downloadPath, bytes: csvBytes.length, rows: csvRows }

  assert.deepEqual(runtimeErrors, [], `浏览器出现运行错误：\n${runtimeErrors.join('\n')}`)
} catch (error) {
  failure = error
  for (const [index, page] of (sampleConfirmed ? context?.pages() ?? [] : []).entries()) {
    try {
      const screenshotPath = resolve(artifactDirectory, `failure-${index + 1}.png`)
      await page.screenshot({ path: screenshotPath, fullPage: true, timeout: 10_000 })
      result.failureScreenshot = screenshotPath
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
}

let offlineSnapshot = { exitCode: 1, signal: null, output: '' }
try {
  offlineSnapshot = await runOfflineSnapshot()
} catch (error) {
  offlineSnapshot.output = String(error.stack ?? error)
  failure ??= error
}
if (offlineSnapshot.exitCode !== 0) {
  failure ??= new Error(`离线分析快照烟测失败 (${offlineSnapshot.signal ?? offlineSnapshot.exitCode})：\n${offlineSnapshot.output}`)
}
if (runtimeErrors.length) failure ??= new Error(runtimeErrors.join('\n'))

result = {
  ...result,
  status: failure ? 'failed' : 'passed',
  failure: failure ? String(failure.stack ?? failure) : null,
  browser: { executablePath: browserExecutablePath, version: browserVersion, node: process.version },
  baseUrl,
  fixedBrowserTime: '2026-12-14T12:00:00Z',
  runtimeErrors,
  offlineSnapshot: {
    exitCode: offlineSnapshot.exitCode,
    signal: offlineSnapshot.signal,
    artifactDirectory: offlineArtifactDirectory
  }
}
await writeFile(resolve(artifactDirectory, 'result.json'), `${JSON.stringify(result, null, 2)}\n`)
await writeFile(resolve(artifactDirectory, 'smoke.log'), [
  `Result: ${failure ? 'failed' : 'passed'}`,
  ...(failure ? [`Failure: ${failure.stack ?? failure}`] : []),
  `Chromium: ${browserExecutablePath} (${browserVersion})`,
  `Base URL: ${baseUrl || 'not started'}`,
  'Production build:',
  ...buildOutput,
  'Vite preview:',
  ...previewOutput,
  'Browser events:',
  ...browserEvents,
  'Offline snapshot subprocess:',
  offlineSnapshot.output || '(no output)',
  'Runtime errors:',
  ...(runtimeErrors.length ? runtimeErrors : ['none'])
].join('\n') + '\n')
console.log(`[烟测] CI 恢复验证产物保存在 ${artifactDirectory}`)

if (failure) {
  console.error(failure)
  process.exitCode = 1
} else {
  console.log('[烟测] 收入预设看板 KPI、指标详情观测与下载 CSV 一致；离线快照烟测通过。')
}

async function buildProduction() {
  const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', 'build'], {
    cwd: workspace,
    stdio: ['ignore', 'pipe', 'pipe']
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
  if (!child || child.spawnError || !child.pid || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit').then(() => true)
  child.kill('SIGTERM')
  if (!await Promise.race([exited, delay(2_000).then(() => false)])) {
    child.kill('SIGKILL')
    await exited
  }
}

function monitorContext(browserContext) {
  browserContext.on('response', response => {
    const entry = { url: response.url(), status: response.status() }
    record('response', entry)
    if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()} ${response.url()}`)
  })
  browserContext.on('page', page => {
    page.on('console', message => {
      const entry = { page: page.url(), level: message.type(), text: message.text() }
      record('console', entry)
      if (message.type() === 'error') runtimeErrors.push(`console.error ${page.url()}: ${message.text()}`)
    })
    page.on('pageerror', error => {
      record('pageerror', { page: page.url(), message: error.message, stack: error.stack })
      runtimeErrors.push(`pageerror ${page.url()}: ${error.message}`)
    })
  })
}

async function runOfflineSnapshot() {
  await mkdir(offlineArtifactDirectory, { recursive: true })
  const output = []
  const child = spawn(process.execPath, ['scripts/smoke_metric_offline_snapshot.mjs'], {
    cwd: workspace,
    env: { ...process.env, METRICDECK_SMOKE_ARTIFACT_DIR: offlineArtifactDirectory },
    stdio: ['ignore', 'pipe', 'pipe']
  })
  child.stdout.on('data', chunk => output.push(chunk.toString()))
  child.stderr.on('data', chunk => output.push(chunk.toString()))
  const [exitCode, signal] = await once(child, 'close')
  const text = output.join('')
  await writeFile(resolve(artifactDirectory, 'offline-snapshot-subprocess.log'), text)
  return { exitCode: exitCode ?? 1, signal, output: text }
}

function record(event, details) {
  browserEvents.push(JSON.stringify({ time: new Date().toISOString(), event, ...details }))
}
