import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = process.cwd()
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

  browser = await chromium.launch({
    headless: true,
    ...(process.env.METRICDECK_CHROMIUM_PATH ? { executablePath: process.env.METRICDECK_CHROMIUM_PATH } : {})
  })
  context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  monitorContext(context)
  const page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })

  await page.getByTestId('scenario-revenue-example').click()
  await waitForStoredDashboard(page, 'revenue-example')
  await openThresholdSettings(page)
  const deleteRule = page.getByTestId(/^threshold-delete-/)
  while (await deleteRule.count()) await deleteRule.first().click()
  await closeThresholdSettings(page)

  const revenueCard = page.locator('[data-testid="kpi-ticker-card"][data-metric-id="metric-revenue"]')
  const status = page.getByTestId('metric-status-metric-revenue')
  const summary = page.getByTestId('metric-alert-summary')
  const alertItem = page.getByTestId('metric-alert-item-metric-revenue')
  const upper = page.getByTestId('threshold-upper-metric-revenue')
  const trendChart = page.getByTestId('spark-trend-chart')
  const chartRegion = trendChart.getByTestId('metric-alert-chart-region')
  const triggerPoints = trendChart.getByTestId(/^threshold-trigger-metric-revenue-/)
  const latestTriggerPoint = trendChart.locator('[data-testid^="threshold-trigger-metric-revenue-"][aria-label^="2026-12-14"]')
  const triggerDescription = /2026-12-14.*720,000.*400,000/
  const startDate = page.getByTestId('derived-date-start')
  const endDate = page.getByTestId('derived-date-end')

  await expect(revenueCard.getByTestId('kpi-display-value')).toContainText('720,000')
  await expect(status).toHaveText('正常')
  await expect(summary).toContainText('所有指标状态正常')
  await expect(chartRegion).toHaveAttribute('data-state', 'healthy')
  await expect(triggerPoints).toHaveCount(0)

  await openThresholdSettings(page)
  await page.getByTestId('threshold-add-metric-revenue').click()
  await upper.fill('400000')
  await expect(status).toHaveText('警告')
  await expect(summary).toContainText('1 项指标')
  await expect(summary).toContainText('高于上限')
  await waitForStoredRevenueUpperBound(page, 400000)
  await closeThresholdSettings(page)
  await alertItem.click()
  await expect(trendChart).toContainText('季度收入')
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(latestTriggerPoint).toBeVisible()
  await expect(latestTriggerPoint).toHaveAttribute('aria-label', triggerDescription)

  await page.reload({ waitUntil: 'domcontentloaded' })
  await waitForStoredDashboard(page, 'revenue-example')
  await expect(status).toHaveText('警告')
  await expect(summary).toContainText('高于上限')
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(latestTriggerPoint).toBeVisible()
  await expect(latestTriggerPoint).toHaveAttribute('aria-label', triggerDescription)
  await openThresholdSettings(page)
  await expect(upper).toHaveValue('400000')
  await closeThresholdSettings(page)

  await startDate.fill('2026-10-01')
  await endDate.fill('2026-10-31')
  await expect(startDate).toHaveValue('2026-10-01')
  await expect(endDate).toHaveValue('2026-10-31')
  await expect(revenueCard.getByTestId('kpi-display-value')).toContainText('280,000')
  await expect(status).toHaveText('正常')
  await expect(summary).toContainText('所有指标状态正常')
  await expect(alertItem).toHaveCount(0)
  await expect(chartRegion).toHaveAttribute('data-state', 'healthy')
  await expect(triggerPoints).toHaveCount(0)

  await page.getByTestId('derived-date-clear').click()
  await expect(revenueCard.getByTestId('kpi-display-value')).toContainText('720,000')
  await expect(status).toHaveText('警告')
  await expect(summary).toContainText('高于上限')
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(latestTriggerPoint).toBeVisible()
  await expect(latestTriggerPoint).toHaveAttribute('aria-label', triggerDescription)

  await openThresholdSettings(page)
  await upper.fill('800000')
  await expect(status).toHaveText('正常')
  await expect(summary).toContainText('所有指标状态正常')
  await expect(alertItem).toHaveCount(0)
  await expect(chartRegion).toHaveAttribute('data-state', 'healthy')
  await expect(triggerPoints).toHaveCount(0)
  await waitForStoredRevenueUpperBound(page, 800000)

  await upper.fill('400000')
  await expect(status).toHaveText('警告')
  await expect(summary).toContainText('高于上限')
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(latestTriggerPoint).toBeVisible()
  await expect(latestTriggerPoint).toHaveAttribute('aria-label', triggerDescription)
  await waitForStoredRevenueUpperBound(page, 400000)

  await page.getByTestId('threshold-delete-metric-revenue').click()
  await expect(upper).toHaveCount(0)
  await expect(page.getByTestId('threshold-add-metric-revenue')).toBeVisible()
  await expect(status).toHaveText('正常')
  await expect(summary).toContainText('所有指标状态正常')
  await expect(alertItem).toHaveCount(0)
  await expect(chartRegion).toHaveAttribute('data-state', 'healthy')
  await expect(triggerPoints).toHaveCount(0)
  await page.waitForFunction(() => {
    const saved = JSON.parse(localStorage.getItem('metricdeck.business-event-dashboard.v1') ?? 'null')
    return saved?.metricThresholds?.every(item => item.metricId !== 'metric-revenue')
  })

  await page.reload({ waitUntil: 'domcontentloaded' })
  await waitForStoredDashboard(page, 'revenue-example')
  await expect(status).toHaveText('正常')
  await expect(summary).toContainText('所有指标状态正常')
  await expect(alertItem).toHaveCount(0)
  await expect(chartRegion).toHaveAttribute('data-state', 'healthy')
  await expect(triggerPoints).toHaveCount(0)
  await openThresholdSettings(page)
  await expect(upper).toHaveCount(0)
  await expect(page.getByTestId('threshold-add-metric-revenue')).toBeVisible()
  await closeThresholdSettings(page)

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  console.log('[烟测通过] 收入阈值设置、保存、重载、日期筛选、编辑和删除；指标卡、异常摘要与图表越界标记同步更新。')
  console.log('[错误检查] console.error、pageerror 和 HTTP 5xx 均为 0；隔离浏览器与预览服务器已验证。')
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

async function openThresholdSettings(page) {
  const details = page.locator('details.threshold-details')
  const toggle = page.getByTestId('threshold-config-toggle')
  await expect(toggle).toBeVisible()
  if (!await details.evaluate(element => element.open)) await toggle.click()
  await expect(page.getByRole('region', { name: '指标阈值设置' })).toBeVisible()
}

async function closeThresholdSettings(page) {
  const details = page.locator('details.threshold-details')
  if (await details.evaluate(element => element.open)) await page.getByTestId('threshold-config-toggle').click()
  await expect(page.getByRole('region', { name: '指标阈值设置' })).toBeHidden()
}

async function waitForStoredRevenueUpperBound(page, upperBound) {
  await page.waitForFunction(expectedUpperBound => {
    const saved = JSON.parse(localStorage.getItem('metricdeck.business-event-dashboard.v1') ?? 'null')
    const rule = saved?.metricThresholds?.find(item => item.metricId === 'metric-revenue')
    return rule?.upperBound === expectedUpperBound
  }, upperBound)
}

async function waitForStoredDashboard(page, scenarioId) {
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('metricdeck.business-event-dashboard.v1') ?? 'null')
    return saved?.id ?? ''
  }), { timeout: 10_000 }).toBe(scenarioId)
}
