import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const runtimeErrors = []
const previewOutput = []
let browser
let context
let server

try {
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = startPreview(port)
  await waitForServer(baseUrl, server)

  browser = await launchBrowser()
  context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  monitorContext(context)
  const page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })

  await page.getByTestId('scenario-revenue-example').click()
  await waitForStoredDashboard(page, 'revenue-example')

  const startDate = page.getByTestId('derived-date-start')
  const endDate = page.getByTestId('derived-date-end')
  await startDate.fill('2026-10-01')
  await endDate.fill('2026-10-31')
  await expect(startDate).toHaveValue('2026-10-01')
  await expect(endDate).toHaveValue('2026-10-31')

  const chart = page.getByTestId('spark-trend-chart')
  const point = chart.locator('[data-testid^="trend-drilldown-point-"][aria-label^="查看 2026-10-31"]')
  await expect(point).toBeVisible()
  const chartPointLabelsBefore = await getDrilldownPointLabels(chart)

  await point.click()
  const panel = page.getByTestId('trend-drilldown-panel')
  await expect(panel).toBeVisible()
  await expect(panel).toContainText('2026-10-31')
  const records = panel.getByTestId('trend-drilldown-record')
  await expect(records).toHaveCount(2)
  await expect(records.nth(0)).toContainText('2026-10-31')
  await expect(records.nth(0)).toContainText('季度收入')
  await expect(records.nth(0)).toContainText('280,000')
  await expect(records.nth(1)).toContainText('2026-10-31')
  await expect(records.nth(1)).toContainText('季度订单')
  await expect(records.nth(1)).toContainText('3,050')
  await expect(startDate).toHaveValue('2026-10-01')
  await expect(endDate).toHaveValue('2026-10-31')

  await page.getByTestId('trend-drilldown-close').click()
  await expect(panel).toHaveCount(0)
  await expect(startDate).toHaveValue('2026-10-01')
  await expect(endDate).toHaveValue('2026-10-31')
  assert.deepEqual(await getDrilldownPointLabels(chart), chartPointLabelsBefore, '关闭明细后趋势图点应保持不变。')

  await page.getByTestId('scenario-smart-campus').click()
  await waitForStoredDashboard(page, 'smart-campus')
  const emptyPoint = page.getByTestId('spark-trend-chart').getByTestId('trend-drilldown-point-0')
  await expect(emptyPoint).toBeVisible()
  await emptyPoint.click()
  const emptyPanel = page.getByTestId('trend-drilldown-panel')
  await expect(emptyPanel).toBeVisible()
  await expect(emptyPanel.getByTestId('trend-drilldown-empty')).toHaveText('当前筛选下未找到对应的原始观测记录')

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  console.log('[烟测] 趋势点明细通过：记录继承当前日期筛选，关闭后筛选和图表点保持不变，无匹配时显示空状态。')
  console.log('[烟测] 浏览器 console.error、pageerror 和 HTTP 5xx：无。')
} finally {
  try {
    await context?.close()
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

function monitorContext(browserContext) {
  const monitorPage = page => {
    page.on('console', message => {
      if (message.type() === 'error') runtimeErrors.push(`console.error ${page.url()}: ${message.text()}`)
    })
    page.on('pageerror', error => runtimeErrors.push(`pageerror ${page.url()}: ${error.message}`))
    page.on('response', response => {
      if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()} ${response.url()}`)
    })
  }
  browserContext.pages().forEach(monitorPage)
  browserContext.on('page', monitorPage)
}

async function waitForStoredDashboard(page, scenarioId) {
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('metricdeck.business-event-dashboard.v1') ?? 'null')
    return saved?.id ?? ''
  }), { timeout: 10_000 }).toBe(scenarioId)
}

async function getDrilldownPointLabels(chart) {
  return chart.locator('[data-testid^="trend-drilldown-point-"]').evaluateAll(points =>
    points.map(point => point.getAttribute('aria-label'))
  )
}
