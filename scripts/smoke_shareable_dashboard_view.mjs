import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = process.cwd()
const tempRoot = await mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'metricdeck-shareable-view-smoke-'))
const runtimeErrors = []
const contexts = []
let browser
let server

try {
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = startVite(port)
  await waitForServer(baseUrl, server)
  browser = await launchBrowser()

  const sourceContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  contexts.push(sourceContext)
  await sourceContext.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl })
  monitorContext(sourceContext)
  const sourcePage = await sourceContext.newPage()
  await sourcePage.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await sourcePage.goto(baseUrl)

  await sourcePage.getByTestId('scenario-revenue-example').click()
  await waitForStoredDashboard(sourcePage, 'revenue-example')
  await createRevenuePerOrderMetric(sourcePage)
  await sourcePage.getByTestId('derived-date-start').fill('2026-10-31')
  await sourcePage.getByTestId('derived-date-end').fill('2026-12-01')
  await expect(sourcePage.getByTestId('derived-date-start')).toHaveValue('2026-10-31')
  await expect(sourcePage.getByTestId('derived-date-end')).toHaveValue('2026-12-01')

  await sourcePage.getByTestId('threshold-config-toggle').click()
  await sourcePage.getByTestId('threshold-warning-metric-revenue').fill('1')
  const revenueAlert = sourcePage.getByTestId('metric-alert-item-metric-revenue')
  await expect(revenueAlert).toBeVisible()
  await revenueAlert.click()
  await expect(sourcePage.getByTestId('spark-trend-chart').locator('.panel-title')).toHaveText('季度收入与订单趋势')

  await delay(650)
  const sourceSnapshot = await captureSourceSnapshot(sourcePage)
  await sourcePage.getByTestId('dashboard-copy-view-link').click()
  await expect(sourcePage.getByTestId('dashboard-copy-view-status')).toHaveText('视图链接已复制。')
  const copiedText = await sourcePage.evaluate(() => navigator.clipboard.readText())
  const copiedUrl = new URL(copiedText)
  assert.equal(copiedUrl.origin, baseUrl, '复制的链接应指向本地仪表盘。')
  assert.equal(copiedUrl.hash, '', '复制的链接不应包含片段。')
  assert.deepEqual([...copiedUrl.searchParams.entries()], [
    ['scenario', 'revenue-example'],
    ['startDate', '2026-10-31'],
    ['endDate', '2026-12-01'],
    ['focusedTrendMetricId', 'metric-revenue']
  ], '复制的链接应包含场景、日期范围和聚焦指标。')

  const recipientContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  contexts.push(recipientContext)
  await recipientContext.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl })
  monitorContext(recipientContext)
  const recipientPage = await recipientContext.newPage()
  await recipientPage.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await recipientPage.goto(baseUrl)
  await recipientPage.getByTestId('scenario-revenue-example').click()
  await waitForStoredDashboard(recipientPage, 'revenue-example')
  await createRevenuePerOrderMetric(recipientPage)
  await recipientPage.getByTestId('derived-date-start').fill('2026-10-01')
  await recipientPage.getByTestId('derived-date-end').fill('2026-10-31')
  await expect(recipientPage.getByTestId('derived-date-start')).toHaveValue('2026-10-01')
  await expect(recipientPage.getByTestId('derived-date-end')).toHaveValue('2026-10-31')
  await assertRevenuePerOrder(recipientPage, '91.80', '季度收入 280,000 ÷ 季度订单 3,050')
  await recipientPage.getByTestId('scenario-smart-campus').click()
  await expect(recipientPage.getByTestId('scenario-smart-campus')).toHaveAttribute('aria-pressed', 'true')
  assert.equal(await recipientPage.evaluate(() => JSON.parse(localStorage.getItem('metricdeck.business-event-dashboard.v1') ?? '{}').id), 'smart-campus')

  await recipientPage.goto(copiedUrl.toString())
  await expect(recipientPage.locator('.deck-main-title')).toHaveText('Northstar 收入与成本目标')
  await expect(recipientPage.getByTestId('derived-date-start')).toHaveValue('2026-10-31')
  await expect(recipientPage.getByTestId('derived-date-end')).toHaveValue('2026-12-01')
  await expect(recipientPage.getByTestId('spark-trend-chart').locator('.panel-title')).toHaveText('季度收入与订单趋势')
  await assertRevenuePerOrder(recipientPage, '91.43', '季度收入 640,000 ÷ 季度订单 7,000')
  await expect(recipientPage.getByTestId('trend-reset-focus')).toBeVisible()
  const novemberTrendDate = recipientPage.getByTestId('spark-trend-chart').locator('svg text.axis-label').getByText('2026-11-30', { exact: true })
  await novemberTrendDate.locator('xpath=..').getByTestId('trend-hit-column').hover({ timeout: 10_000 })
  const restoredTrendTooltip = recipientPage.getByTestId('trend-tooltip')
  await expect(restoredTrendTooltip).toContainText('2026-11-30')
  await expect(restoredTrendTooltip).toContainText('640000 $')
  await expect(restoredTrendTooltip).toContainText('7000 单')

  await recipientPage.reload()
  await assertRestoredRevenueView(recipientPage)
  const recipientNewPage = await recipientContext.newPage()
  await recipientNewPage.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await recipientNewPage.goto(copiedUrl.toString())
  await assertRestoredRevenueView(recipientNewPage)

  await recipientPage.getByTestId('derived-date-clear').click()
  await expect(recipientPage.getByTestId('derived-date-start')).toHaveValue('')
  await expect(recipientPage.getByTestId('derived-date-end')).toHaveValue('')
  await recipientPage.getByTestId('trend-reset-focus').click()
  await expect(recipientPage.getByTestId('trend-reset-focus')).toHaveCount(0)
  await assertRevenuePerOrder(recipientPage, '90.00', '季度收入 720,000 ÷ 季度订单 8,000')
  await recipientPage.getByTestId('dashboard-copy-view-link').click()
  await expect(recipientPage.getByTestId('dashboard-copy-view-status')).toHaveText('视图链接已复制。')
  const unfilteredUrl = new URL(await recipientPage.evaluate(() => navigator.clipboard.readText()))
  assert.equal(unfilteredUrl.origin, baseUrl, '无筛选视图链接应指向本地仪表盘。')
  assert.deepEqual([...unfilteredUrl.searchParams.entries()], [
    ['scenario', 'revenue-example']
  ], '无筛选视图链接应仅包含场景参数。')
  await recipientPage.goto(unfilteredUrl.toString())
  await expect(recipientPage.locator('.deck-main-title')).toHaveText('Northstar 收入与成本目标')
  await expect(recipientPage.getByTestId('derived-date-start')).toHaveValue('')
  await expect(recipientPage.getByTestId('derived-date-end')).toHaveValue('')
  await expect(recipientPage.getByTestId('trend-reset-focus')).toHaveCount(0)
  await assertRevenuePerOrder(recipientPage, '90.00', '季度收入 720,000 ÷ 季度订单 8,000')

  await assertViewFallback(recipientPage, baseUrl, [
    ['scenario', 'not-a-scenario'],
    ['startDate', '2026-10-31'],
    ['endDate', '2026-12-01']
  ], {
    title: '极光生态园区空间与能源驾驶舱',
    status: '链接中的场景无效，已显示默认场景。'
  })
  await assertViewFallback(recipientPage, baseUrl, [
    ['scenario', 'revenue-example'],
    ['scenario', 'smart-campus'],
    ['startDate', '2026-10-31'],
    ['endDate', '2026-12-01']
  ], {
    title: '极光生态园区空间与能源驾驶舱',
    status: '链接中的场景无效，已显示默认场景。'
  })
  await assertViewFallback(recipientPage, baseUrl, [
    ['scenario', 'revenue-example'],
    ['startDate', '2026-02-30'],
    ['endDate', '2026-03-01']
  ], {
    title: 'Northstar 收入与成本目标',
    status: '链接中的日期范围无效或不适用于当前数据，已显示该场景的完整数据。'
  })
  await assertViewFallback(recipientPage, baseUrl, [
    ['scenario', 'revenue-example'],
    ['startDate', '2026-10-31'],
    ['startDate', '2026-11-01'],
    ['endDate', '2026-12-01']
  ], {
    title: 'Northstar 收入与成本目标',
    status: '链接中的日期范围无效或不适用于当前数据，已显示该场景的完整数据。'
  })
  await assertViewFallback(recipientPage, baseUrl, [
    ['scenario', 'revenue-example'],
    ['focusedTrendMetricId', 'not-a-metric']
  ], {
    title: 'Northstar 收入与成本目标',
    status: '链接中的指标筛选无效，已忽略该筛选。',
    focusIgnored: true
  })
  await assertViewFallback(recipientPage, baseUrl, [
    ['scenario', 'revenue-example'],
    ['focusedTrendMetricId', 'metric-revenue'],
    ['focusedTrendMetricId', 'metric-revenue']
  ], {
    title: 'Northstar 收入与成本目标',
    status: '链接中的指标筛选无效，已忽略该筛选。',
    focusIgnored: true
  })

  assert.deepEqual(await captureSourceSnapshot(sourcePage), sourceSnapshot, '打开分享链接不应改变来源页面状态或本地存储。')
  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  console.log('[smoke] Shareable dashboard view passed: clipboard URL restores scenario, date range, and focused metric despite conflicting local state; invalid and duplicate query parameters fall back safely.')
  console.log('[smoke] Source page state/storage remained unchanged; browser console/page errors and HTTP 5xx: none.')
} finally {
  try {
    await Promise.all(contexts.map(context => context.close()))
  } finally {
    try {
      await browser?.close()
    } finally {
      try {
        await stopVite(server)
      } finally {
        await rm(tempRoot, { recursive: true, force: true })
      }
    }
  }
}

async function reservePort() {
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object', '无法预留 Vite 端口。')
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))
  return address.port
}

function startVite(port) {
  const child = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: workspace, stdio: 'ignore' }
  )
  child.on('error', error => { child.spawnError = error })
  child.on('exit', (code, signal) => {
    child.exitStatus = { code, signal }
    console.log(`[smoke] Vite exit: code=${code ?? 'null'} signal=${signal ?? 'null'}`)
  })
  console.log(`[smoke] Vite started: pid=${child.pid ?? 'unavailable'} port=${port}`)
  return child
}

async function stopVite(child) {
  if (!child) return
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit').then(() => true)
    child.kill('SIGTERM')
    if (!await Promise.race([exited, delay(2_000).then(() => false)])) {
      child.kill('SIGKILL')
      await exited
    }
  }
  const status = child.exitStatus ?? { code: child.exitCode, signal: child.signalCode }
  console.log(`[smoke] Vite stopped: code=${status.code ?? 'null'} signal=${status.signal ?? 'null'}`)
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (child.spawnError) throw new Error(`无法启动 Vite：${child.spawnError.message}`)
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Vite 提前退出，代码 ${child.exitCode ?? child.signalCode}。`)
    }
    try {
      const response = await fetch(url)
      if (response.status >= 500) throw new Error(`Vite 返回 HTTP ${response.status}：${url}`)
      if (response.ok) return
    } catch (error) {
      if (error.message.startsWith('Vite 返回')) throw error
    }
    await delay(250)
  }
  throw new Error(`MetricDeck 未能在 30 秒内启动：${url}`)
}

async function launchBrowser() {
  const launchOptions = { headless: true }
  if (process.env.METRICDECK_CHROMIUM_PATH) launchOptions.executablePath = process.env.METRICDECK_CHROMIUM_PATH
  return chromium.launch(launchOptions)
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
    const saved = localStorage.getItem('metricdeck.business-event-dashboard.v1')
    return saved ? JSON.parse(saved).id : ''
  }), { timeout: 10_000 }).toBe(scenarioId)
}

async function createRevenuePerOrderMetric(page) {
  await page.getByTestId('formula-builder-open').click()
  await page.getByTestId('formula-label').fill('Revenue per order')
  await page.getByTestId('formula-metric-search').fill('季度收入')
  await page.getByTestId('formula-metric-metric-revenue').click()
  await page.getByTestId('formula-operator-divide').click()
  await page.getByTestId('formula-metric-search').fill('季度订单')
  await page.getByTestId('formula-metric-metric-orders').click()
  await expect(page.getByTestId('formula-expression')).toHaveValue('{metric-revenue} / {metric-orders}')
  await page.getByTestId('formula-format').selectOption('currency')
  await page.getByTestId('formula-save').click()
  await expect(page.getByTestId('derived-scorecard-derived-revenue-per-order')).toBeVisible()
}

async function assertRevenuePerOrder(page, value, ratio) {
  const scorecard = page.getByTestId('derived-scorecard-derived-revenue-per-order')
  await expect(scorecard.locator('.derived-metric-value')).toHaveText(`${value} $`)
  await expect(scorecard.locator('.derived-metric-ratio')).toHaveText(ratio)
}

async function assertRestoredRevenueView(page) {
  await expect(page.locator('.deck-main-title')).toHaveText('Northstar 收入与成本目标')
  await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-10-31')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-12-01')
  await expect(page.getByTestId('spark-trend-chart').locator('.panel-title')).toHaveText('季度收入与订单趋势')
  await expect(page.getByTestId('trend-reset-focus')).toBeVisible()
  await assertRevenuePerOrder(page, '91.43', '季度收入 640,000 ÷ 季度订单 7,000')
}

async function captureSourceSnapshot(page) {
  return page.evaluate(() => ({
    url: location.href,
    title: document.querySelector('.deck-main-title')?.textContent?.trim() ?? '',
    startDate: document.querySelector('[data-testid="derived-date-start"]')?.value ?? '',
    endDate: document.querySelector('[data-testid="derived-date-end"]')?.value ?? '',
    chartTitle: document.querySelector('[data-testid="spark-trend-chart"] .panel-title')?.textContent?.trim() ?? '',
    storage: Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)])
  }))
}

async function assertViewFallback(page, baseUrl, parameters, expected) {
  const url = new URL(baseUrl)
  for (const [key, value] of parameters) url.searchParams.append(key, value)
  await page.goto(url.toString())
  await expect(page.locator('.deck-main-title')).toHaveText(expected.title)
  await expect(page.getByTestId('dashboard-copy-view-status')).toHaveText(expected.status)
  if (expected.title === '极光生态园区空间与能源驾驶舱') {
    await expect(page.getByTestId('scenario-smart-campus')).toHaveAttribute('aria-pressed', 'true')
    await expect(page.getByTestId('derived-date-filter')).toHaveCount(0)
  }
  if (expected.status.includes('日期范围')) {
    await expect(page.getByTestId('derived-date-start')).toHaveValue('')
    await expect(page.getByTestId('derived-date-end')).toHaveValue('')
  }
  if (expected.focusIgnored) {
    await expect(page.getByTestId('trend-reset-focus')).toHaveCount(0)
  }
}
