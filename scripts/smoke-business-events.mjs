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
const tempRoot = await mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'metricdeck-business-events-smoke-'))
const userDataDir = join(tempRoot, 'chromium-profile')
const runtimeErrors = []
let server
let context

try {
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = startVite(port, 'initial')
  await waitForServer(baseUrl, server)
  context = await launchPersistentContext(userDataDir)
  monitorContext(context)

  let page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await openRevenuePreset(page, baseUrl)

  const detail = page.getByTestId('metric-detail-dialog')
  const editor = detail.getByTestId('business-event-editor')
  const chart = page.getByTestId('spark-trend-chart')
  const rangeTitle = '收入促销活动'
  const rangeDescription = '季度促销活动期间的收入变化。'
  const editedRangeDescription = '复盘确认，促销活动带动收入增长。'
  const dayTitle = '结算日调整'
  const dayDescription = '结算流程调整导致当日数据波动。'

  await createEvent(editor, {
    title: rangeTitle,
    startDate: '2026-10-01',
    endDate: '2026-10-31',
    description: rangeDescription
  })
  const rangeMarker = chart.locator('.business-event-marker[data-start-date="2026-10-01"][data-end-date="2026-10-31"]')
  await expect(rangeMarker).toHaveAttribute('data-event-kind', 'range')

  await createEvent(editor, {
    title: dayTitle,
    startDate: '2026-11-30',
    endDate: '2026-11-30',
    description: dayDescription
  })
  const dayMarker = chart.locator('.business-event-marker[data-start-date="2026-11-30"][data-end-date="2026-11-30"]')
  await expect(dayMarker).toHaveAttribute('data-event-kind', 'day')

  await page.getByTestId('metric-detail-close').click()
  await rangeMarker.locator('.business-event-target').click()
  const detailsDialog = page.getByTestId('business-event-dialog')
  const details = detailsDialog.getByTestId('business-event-details')
  await expect(details).toContainText(rangeTitle)
  await expect(details).toContainText(rangeDescription)
  await detailsDialog.getByRole('button', { name: '关闭业务事件' }).click()

  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const rangeEvent = editor.getByTestId('business-event-item').filter({ hasText: rangeTitle })
  await rangeEvent.getByRole('button', { name: '编辑' }).click()
  await editor.getByTestId('event-description').fill(editedRangeDescription)
  await editor.getByTestId('event-save').click()
  await expect(rangeEvent).toContainText(editedRangeDescription)

  const dayEvent = editor.getByTestId('business-event-item').filter({ hasText: dayTitle })
  await dayEvent.getByRole('button', { name: '删除' }).click()
  await expect(editor.getByTestId('business-event-item').filter({ hasText: dayTitle })).toHaveCount(0)
  await expect(dayMarker).toHaveCount(0)
  await expect(rangeMarker).toHaveAttribute('data-event-kind', 'range')
  await page.getByTestId('metric-detail-close').click()

  console.log('[smoke] First UI session passed; closing Chromium and Vite before persistence check.')
  await context.close()
  context = null
  await stopVite(server)
  server = null

  server = startVite(port, 'restart')
  await waitForServer(baseUrl, server)
  context = await launchPersistentContext(userDataDir)
  monitorContext(context)
  page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await page.goto(baseUrl)
  await page.getByTestId('metric-detail-open-metric-revenue').click()

  const restoredEditor = page.getByTestId('metric-detail-dialog').getByTestId('business-event-editor')
  const restoredRange = restoredEditor.getByTestId('business-event-item').filter({ hasText: rangeTitle })
  await expect(restoredRange).toContainText(editedRangeDescription)
  await expect(restoredEditor.getByTestId('business-event-item').filter({ hasText: dayTitle })).toHaveCount(0)
  const restoredChart = page.getByTestId('spark-trend-chart')
  await expect(restoredChart.locator('.business-event-marker[data-start-date="2026-10-01"][data-end-date="2026-10-31"]'))
    .toHaveAttribute('data-event-kind', 'range')
  await expect(restoredChart.locator('.business-event-marker[data-start-date="2026-11-30"]')).toHaveCount(0)

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  console.log('[smoke] Business events passed: UI create/view/edit/delete and local recovery after Chromium + Vite restart.')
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

function startVite(port, session) {
  const child = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: workspace, stdio: 'ignore' }
  )
  child.on('error', error => { child.spawnError = error })
  child.on('exit', (code, signal) => {
    child.exitStatus = { code, signal }
    console.log(`[smoke] Vite ${session} exit: code=${code ?? 'null'} signal=${signal ?? 'null'}`)
  })
  console.log(`[smoke] Vite ${session} started: pid=${child.pid ?? 'unavailable'} port=${port}`)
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

async function openRevenuePreset(page, baseUrl) {
  await page.goto(baseUrl)
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const detail = page.getByTestId('metric-detail-dialog')
  await expect(detail).toBeVisible()
  await expect(detail.getByTestId('business-event-editor')).toBeVisible()
}

async function createEvent(editor, event) {
  await editor.getByTestId('event-add').click()
  await editor.getByTestId('event-title').fill(event.title)
  await editor.getByTestId('event-start').fill(event.startDate)
  await editor.getByTestId('event-end').fill(event.endDate)
  await editor.getByTestId('event-description').fill(event.description)
  await editor.getByTestId('event-save').click()
  const savedEvent = editor.getByTestId('business-event-item').filter({ hasText: event.title })
  await expect(savedEvent).toContainText(event.startDate)
  if (event.endDate !== event.startDate) await expect(savedEvent).toContainText(event.endDate)
  await expect(savedEvent).toContainText(event.description)
}
