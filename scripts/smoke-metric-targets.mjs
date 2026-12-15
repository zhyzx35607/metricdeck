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
const tempRoot = await mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'metricdeck-smoke-'))
const userDataDir = join(tempRoot, 'chromium-profile')
const runtimeErrors = []
let server
let context

try {
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = startVite(port)
  await waitForServer(baseUrl, server)
  context = await launchPersistentContext(userDataDir)
  monitorContext(context)

  let page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await openRevenueGoal(page, baseUrl)
  const revenueCard = page.locator('[data-metric-id="metric-revenue"]')
  await expect(revenueCard.getByTestId('kpi-goal-unset-summary')).toContainText('尚未设置本周或本月目标')

  const panel = page.getByTestId('metric-goal-panel')
  await panel.getByTestId('metric-goal-period').selectOption('month')
  await panel.getByTestId('metric-goal-target').fill('900000')
  await panel.getByTestId('metric-goal-save').click()
  await assertGoal(panel, '900,000', '还差 820,000')

  await panel.getByTestId('metric-goal-period').selectOption('week')
  await panel.getByTestId('metric-goal-target').fill('800000')
  await panel.getByTestId('metric-goal-save').click()
  await assertGoal(panel, '800,000', '还差 720,000')
  await page.getByTestId('metric-detail-close').click()
  await assertDashboardProgress(page, '本周目标 800,000', '还差 720,000')

  await context.close()
  context = null
  await stopVite(server)
  server = null

  server = startVite(port)
  await waitForServer(baseUrl, server)
  context = await launchPersistentContext(userDataDir)
  monitorContext(context)
  page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  await page.getByTestId('scenario-revenue-example').click()
  await assertDashboardProgress(page, '本周目标 800,000', '还差 720,000')
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const restoredPanel = page.getByTestId('metric-goal-panel')
  await expect(restoredPanel).toBeVisible()
  await restoredPanel.getByTestId('metric-goal-period').selectOption('month')
  await expect(restoredPanel.getByTestId('metric-goal-target')).toHaveValue('900000')
  await expect(restoredPanel.getByTestId('metric-goal-current')).toContainText('80,000')
  await restoredPanel.getByTestId('metric-goal-period').selectOption('week')
  await expect(restoredPanel.getByTestId('metric-goal-target')).toHaveValue('800000')
  await assertGoal(restoredPanel, '800,000', '还差 720,000')
  await page.getByTestId('metric-detail-close').click()

  const weeklyProgress = page.locator('[data-metric-id="metric-revenue"] [data-period="week"]')
  const beforeRefreshCurrent = await weeklyProgress.locator('.kpi-goal-legend span').first().innerText()
  const beforeRefreshGap = await weeklyProgress.locator('.kpi-goal-gap').innerText()
  await page.getByTestId('open-studio-btn').click()
  await page.getByLabel('遥测接口地址').fill('')
  await page.getByTestId('live-stream-toggle').click()
  await expect(page.getByTestId('live-stream-toggle')).toContainText('停止遥测')
  await page.getByTestId('drawer-close-btn').click()
  await page.clock.runFor(2_400)
  await expect.poll(() => weeklyProgress.locator('.kpi-goal-legend span').first().innerText()).not.toBe(beforeRefreshCurrent)
  await expect.poll(() => weeklyProgress.locator('.kpi-goal-gap').innerText()).not.toBe(beforeRefreshGap)

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  console.log('指标目标烟测通过：收入周/月目标、仪表盘差距、完整重启后的数据恢复及模拟遥测刷新后的差距更新正确；无浏览器错误或 HTTP 5xx。')
} finally {
  try {
    await context?.close()
  } finally {
    try {
      await stopVite(server)
    } finally {
      await rm(tempRoot, { recursive: true, force: true })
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
  return child
}

async function stopVite(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit').then(() => true)
  child.kill('SIGTERM')
  if (!await Promise.race([exited, delay(2_000).then(() => false)])) {
    child.kill('SIGKILL')
    await exited
  }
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

async function launchPersistentContext(profilePath) {
  const launchOptions = { headless: true }
  if (process.env.METRICDECK_CHROMIUM_PATH) launchOptions.executablePath = process.env.METRICDECK_CHROMIUM_PATH
  return chromium.launchPersistentContext(profilePath, launchOptions)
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

async function openRevenueGoal(page, baseUrl) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  await expect(page.getByTestId('metric-goal-panel')).toBeVisible()
}

async function assertGoal(panel, target, gap) {
  await expect(panel.getByTestId('metric-goal-current')).toContainText('80,000')
  await expect(panel.getByTestId('metric-goal-target-value')).toContainText(target)
  await expect(panel.getByTestId('metric-goal-gap')).toContainText(gap)
}

async function assertDashboardProgress(page, target, gap) {
  const revenueCard = page.locator('[data-testid="kpi-ticker-card"]').filter({ hasText: '季度收入' })
  const progress = revenueCard.getByTestId('kpi-goal-summary')
  await expect(progress).toContainText(target)
  await expect(progress).toContainText('当前 80,000')
  await expect(progress).toContainText(gap)
}
