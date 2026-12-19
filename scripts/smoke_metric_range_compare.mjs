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

  const toggle = page.getByTestId('dashboard-period-comparison-toggle')
  const comparison = page.getByTestId('dashboard-period-comparison')
  await expect(toggle).toBeVisible()
  await toggle.click()
  await expect(comparison).toBeVisible()

  const currentStart = comparison.getByTestId('dashboard-period-current-start')
  const currentEnd = comparison.getByTestId('dashboard-period-current-end')
  const previousStart = comparison.getByTestId('dashboard-period-previous-start')
  const previousEnd = comparison.getByTestId('dashboard-period-previous-end')
  const revenueRow = comparison.getByTestId('dashboard-period-comparison-metric-metric-revenue')

  await currentStart.fill('2026-11-01')
  await currentEnd.fill('2026-11-30')
  await expect(currentStart).toHaveValue('2026-11-01')
  await expect(currentEnd).toHaveValue('2026-11-30')
  await expect(previousStart).toHaveValue('2026-10-01')
  await expect(previousEnd).toHaveValue('2026-10-31')
  await expectComparison(revenueRow, {
    current: '360,000 $',
    previous: '280,000 $',
    difference: '+80,000 $',
    percent: '+28.57%'
  })

  await previousStart.fill('2026-11-01')
  await previousEnd.fill('2026-11-30')
  await expectComparison(revenueRow, {
    current: '360,000 $',
    previous: '360,000 $',
    difference: '0 $',
    percent: '0%'
  })

  await comparison.getByTestId('dashboard-period-previous-reset').click()
  await expect(previousStart).toHaveValue('2026-10-01')
  await expect(previousEnd).toHaveValue('2026-10-31')
  await expectComparison(revenueRow, {
    current: '360,000 $',
    previous: '280,000 $',
    difference: '+80,000 $',
    percent: '+28.57%'
  })

  await currentStart.fill('2026-11-30')
  await currentEnd.fill('2026-11-01')
  await expect(revenueRow.getByTestId('comparison-status')).toContainText('请填写有效的周期日期')
  await expectComparison(revenueRow, {
    current: '暂无数据',
    previous: '暂无数据',
    difference: '—',
    percent: '—'
  })

  await currentStart.fill('2026-11-01')
  await currentEnd.fill('2026-11-30')
  await expect(previousStart).toHaveValue('2026-10-01')
  await expect(previousEnd).toHaveValue('2026-10-31')
  await expectComparison(revenueRow, {
    current: '360,000 $',
    previous: '280,000 $',
    difference: '+80,000 $',
    percent: '+28.57%'
  })

  await currentStart.fill('2027-02-01')
  await currentEnd.fill('2027-02-28')
  await expect(currentStart).toHaveValue('2027-02-01')
  await expect(currentEnd).toHaveValue('2027-02-28')
  await expect(previousStart).toHaveValue('2027-01-01')
  await expect(previousEnd).toHaveValue('2027-01-31')
  await expectComparison(revenueRow, {
    current: '暂无数据',
    previous: '暂无数据',
    difference: '—',
    percent: '—'
  })
  await expect(revenueRow.getByTestId('comparison-status')).toContainText('本期和上期均暂无数据')

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  console.log('[烟测] 收入范围对比通过：360,000 $ 对 280,000 $，差额 +80,000 $，变化 +28.57%。')
  console.log('[烟测] 手动上期与恢复自动上期通过：同周期差额 0 $，变化 0%。')
  console.log('[烟测] 无效日期范围明确提示“请填写有效的周期日期”。')
  console.log('[烟测] 无数据范围明确提示“本期和上期均暂无数据”。')
  console.log('[烟测] 浏览器 console/page 错误及 HTTP 5xx 检查通过。')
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

async function launchBrowser() {
  const executablePath = process.env.METRICDECK_CHROMIUM_PATH
    ? resolve(workspace, process.env.METRICDECK_CHROMIUM_PATH)
    : chromium.executablePath()
  try {
    await access(executablePath, constants.X_OK)
  } catch {
    throw new Error(`找不到可执行 Chromium：${executablePath}。设置 METRICDECK_CHROMIUM_PATH 指向已有浏览器，或设置 PLAYWRIGHT_BROWSERS_PATH 指向已有缓存。此烟测不会自动下载浏览器。`)
  }
  return chromium.launch({ headless: true, executablePath })
}

function monitorContext(browserContext) {
  browserContext.on('page', page => {
    page.on('console', message => {
      if (message.type() === 'error') runtimeErrors.push(`console.error ${page.url()}: ${message.text()}`)
    })
    page.on('pageerror', error => runtimeErrors.push(`pageerror ${page.url()}: ${error.message}`))
    page.on('response', response => {
      if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()} ${response.url()}`)
    })
  })
}

async function waitForStoredDashboard(page, scenarioId) {
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('metricdeck.business-event-dashboard.v1') ?? 'null')
    return saved?.id ?? ''
  }), { timeout: 10_000 }).toBe(scenarioId)
}

async function expectComparison(row, values) {
  await expect(row.getByTestId('current-value')).toHaveText(values.current)
  await expect(row.getByTestId('previous-value')).toHaveText(values.previous)
  await expect(row.getByTestId('difference')).toHaveText(values.difference)
  await expect(row.getByTestId('percent-change')).toHaveText(values.percent)
}
