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
const tempRoot = await mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'metricdeck-dashboard-snapshot-smoke-'))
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

  const page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await page.goto(baseUrl)
  await page.getByTestId('scenario-revenue-example').click()
  await expect(page.locator('.deck-main-title')).toHaveText('Northstar 收入与成本目标')

  await page.getByTestId('formula-builder-open').click()
  await page.getByTestId('formula-label').fill('Revenue snapshot')
  await page.getByTestId('formula-metric-search').fill('季度收入')
  await page.getByTestId('formula-metric-metric-revenue').click()
  await expect(page.getByTestId('formula-expression')).toHaveValue('{metric-revenue}')
  await page.getByTestId('formula-format').selectOption('currency')
  await page.getByTestId('formula-save').click()

  const derivedMetric = page.getByTestId('derived-scorecard-derived-revenue-snapshot')
  await expect(derivedMetric).toBeVisible()

  await setDerivedDateRange(page, '2026-10-01', '2026-10-31')
  await expect(derivedMetric.locator('.derived-metric-value')).toContainText('280,000')
  await page.getByTestId('dashboard-local-snapshot-save').click()

  const snapshotDialog = page.getByTestId('local-snapshot-dialog')
  await expect(snapshotDialog).toBeVisible()
  await expect(snapshotDialog.getByTestId('local-snapshot-empty')).toContainText('首次本地存档')
  await expect(snapshotDialog.getByTestId('local-snapshot-status')).toContainText('首次存档')
  await snapshotDialog.getByRole('button', { name: '关闭本地快照对比' }).click()

  await page.clock.fastForward(1_000)
  await setDerivedDateRange(page, '2026-12-01', '2026-12-14')
  await expect(derivedMetric.locator('.derived-metric-value')).toContainText('720,000')
  await page.getByTestId('dashboard-local-snapshot-save').click()
  await expect(snapshotDialog).toBeVisible()
  await expect(snapshotDialog.getByTestId('local-snapshot-status')).toContainText('最近两次存档的指标对比')

  const metricRow = snapshotDialog.locator('.local-snapshot-table tbody tr').filter({
    has: page.getByRole('rowheader', { name: 'Revenue snapshot' })
  })
  await expect(metricRow).toHaveCount(1)
  await expect(metricRow.locator('td').nth(0)).toHaveText('720,000 $')
  await expect(metricRow.locator('td').nth(1)).toHaveText('280,000 $')
  await expect(metricRow.locator('td').nth(2)).toHaveText('+440,000 $')
  await expect(metricRow.locator('.local-snapshot-status-pill')).toHaveText('上升')
  await expect(metricRow.locator('.local-snapshot-status-pill')).toHaveClass(/is-increased/)

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  console.log('[smoke] Dashboard snapshots passed: formula metric saved for October and December ranges, with 720,000 current, 280,000 previous, +440,000 delta, and increased status.')
  console.log('[smoke] Browser console/page errors and HTTP 5xx: none.')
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

async function setDerivedDateRange(page, startDate, endDate) {
  await page.getByTestId('derived-date-start').fill(startDate)
  await page.getByTestId('derived-date-end').fill(endDate)
  await expect(page.getByTestId('derived-date-start')).toHaveValue(startDate)
  await expect(page.getByTestId('derived-date-end')).toHaveValue(endDate)
}
