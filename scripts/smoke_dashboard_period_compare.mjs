import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = process.cwd()
const runtimeErrors = []
const contexts = []
const previewOutput = []
let browser
let server

try {
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = startPreview(port)
  await waitForServer(baseUrl, server)

  browser = await launchBrowser()
  const sourceContext = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  contexts.push(sourceContext)
  await sourceContext.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl })
  monitorContext(sourceContext)
  const sourcePage = await sourceContext.newPage()
  await sourcePage.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await sourcePage.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })

  await sourcePage.getByTestId('scenario-revenue-example').click()
  await waitForStoredDashboard(sourcePage, 'revenue-example')
  await sourcePage.getByTestId('metric-detail-open-metric-revenue').click()

  const comparison = sourcePage.getByTestId('metric-detail-dialog').getByTestId('metric-comparison-panel')
  await expect(comparison).toBeVisible()
  await comparison.getByTestId('comparison-current-start').fill('2026-11-01')
  await comparison.getByTestId('comparison-current-end').fill('2026-12-01')
  await expect(comparison.getByTestId('comparison-previous-start')).toHaveValue('2026-10-01')
  await expect(comparison.getByTestId('comparison-previous-end')).toHaveValue('2026-10-31')
  await assertComparison(comparison)

  await comparison.getByTestId('comparison-copy-link').click()
  await expect(comparison.getByTestId('comparison-copy-link-status')).toHaveText('视图链接已复制。')

  const copiedUrl = new URL(await sourcePage.evaluate(() => navigator.clipboard.readText()))
  assert.equal(copiedUrl.origin, baseUrl, '复制的对比链接应指向本地仪表盘。')
  assert.equal(copiedUrl.hash, '', '复制的对比链接不应包含片段。')
  assert.deepEqual(copiedUrl.searchParams.getAll('scenario'), ['revenue-example'])
  assert.deepEqual(copiedUrl.searchParams.getAll('startDate'), ['2026-11-01'])
  assert.deepEqual(copiedUrl.searchParams.getAll('endDate'), ['2026-12-01'])
  assert.deepEqual(copiedUrl.searchParams.getAll('comparisonMetricId'), ['metric-revenue'])
  assert.deepEqual(copiedUrl.searchParams.getAll('comparisonStartDate'), ['2026-10-01'])
  assert.deepEqual(copiedUrl.searchParams.getAll('comparisonEndDate'), ['2026-10-31'])

  const recipientContext = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  contexts.push(recipientContext)
  monitorContext(recipientContext)
  const recipientPage = await recipientContext.newPage()
  await recipientPage.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await recipientPage.goto(copiedUrl.toString(), { waitUntil: 'domcontentloaded', timeout: 90_000 })

  const restoredComparison = recipientPage.getByTestId('metric-detail-dialog').getByTestId('metric-comparison-panel')
  await expect(restoredComparison).toBeVisible()
  await expect(restoredComparison.getByTestId('comparison-current-start')).toHaveValue('2026-11-01')
  await expect(restoredComparison.getByTestId('comparison-current-end')).toHaveValue('2026-12-01')
  await expect(restoredComparison.getByTestId('comparison-previous-start')).toHaveValue('2026-10-01')
  await expect(restoredComparison.getByTestId('comparison-previous-end')).toHaveValue('2026-10-31')
  await expect(restoredComparison.getByTestId('comparison-current-period')).toHaveText('2026-11-01 至 2026-12-01')
  await expect(restoredComparison.getByTestId('comparison-previous-period')).toHaveText('2026-10-01 至 2026-10-31')
  await assertComparison(restoredComparison)

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  console.log('[smoke] Dashboard period comparison share passed: copied URL restores metric and comparison dates in a fresh browser context.')
  console.log('[smoke] Current/previous values, difference, and percentage change match; browser console/page errors and HTTP 5xx: none.')
} finally {
  try {
    await Promise.all(contexts.map(context => context.close()))
  } finally {
    try {
      await browser?.close()
    } finally {
      await stopPreview(server)
    }
  }
}

async function reservePort() {
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object', '无法预留 Vite preview 端口。')
  await new Promise((resolvePort, reject) => reservation.close(error => error ? reject(error) : resolvePort()))
  return address.port
}

function startPreview(port) {
  const child = spawn(
    process.execPath,
    [resolve(workspace, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: workspace, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  child.on('error', error => { child.spawnError = error })
  child.on('exit', (code, signal) => { child.exitStatus = { code, signal } })
  child.stdout.on('data', chunk => previewOutput.push(chunk.toString()))
  child.stderr.on('data', chunk => previewOutput.push(chunk.toString()))
  return child
}

async function stopPreview(child) {
  if (!child) return
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit').then(() => true)
    child.kill('SIGTERM')
    if (!await Promise.race([exited, delay(2_000).then(() => false)])) {
      child.kill('SIGKILL')
      await exited
    }
  }
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (child.spawnError) throw new Error(`无法启动 Vite preview：${child.spawnError.message}`)
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Vite preview 提前退出：${previewOutput.join('').slice(-2_000)}`)
    }
    try {
      const response = await fetch(url)
      if (response.status >= 500) throw new Error(`Vite preview 返回 HTTP ${response.status}：${url}`)
      if (response.ok) return
    } catch (error) {
      if (error.message.startsWith('Vite preview 返回')) throw error
    }
    await delay(250)
  }
  throw new Error(`MetricDeck preview 未能在 30 秒内启动：${url}\n${previewOutput.join('').slice(-2_000)}`)
}

async function launchBrowser() {
  const executablePath = process.env.METRICDECK_CHROMIUM_PATH
    ? resolve(workspace, process.env.METRICDECK_CHROMIUM_PATH)
    : chromium.executablePath()
  try {
    await access(executablePath, constants.X_OK)
  } catch {
    throw new Error(`找不到可执行 Chromium：${executablePath}。设置 METRICDECK_CHROMIUM_PATH 指向已有浏览器，或运行 npx playwright install chromium。此烟测不会自动下载浏览器。`)
  }
  return chromium.launch({ headless: true, executablePath })
}

function monitorContext(context) {
  const monitorPage = page => {
    page.on('console', message => {
      if (message.type() === 'error') runtimeErrors.push(`console.error ${page.url()}: ${message.text()}`)
    })
    page.on('pageerror', error => runtimeErrors.push(`pageerror ${page.url()}: ${error.message}`))
    page.on('response', response => {
      if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()} ${response.url()}`)
    })
  }
  context.pages().forEach(monitorPage)
  context.on('page', monitorPage)
}

async function waitForStoredDashboard(page, scenarioId) {
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('metricdeck.business-event-dashboard.v1') ?? 'null')
    return saved?.id ?? ''
  }), { timeout: 10_000 }).toBe(scenarioId)
}

async function assertComparison(comparison) {
  await assertMetricNumber(comparison.getByTestId('comparison-current-value'), 360000)
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 280000)
  await assertMetricNumber(comparison.getByTestId('comparison-difference'), 80000)
  await expect(comparison.getByTestId('comparison-difference')).toContainText('+80,000 $')
  await expect(comparison.getByTestId('comparison-change')).toContainText('+28.57%')
}

async function assertMetricNumber(locator, expected) {
  await expect.poll(async () => {
    const text = await locator.textContent()
    const number = Number(text?.replace(/[^\d.-]/g, ''))
    return Number.isFinite(number) ? number : null
  }).toBe(expected)
}
