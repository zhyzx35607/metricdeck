import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { access, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = process.cwd()
const tempRoot = await mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'metricdeck-dashboard-ci-recovery-'))
const userDataDir = join(tempRoot, 'chromium-profile')
const screenshotPath = resolve(
  process.env.METRICDECK_SCREENSHOT_PATH ?? join(process.env.TMPDIR ?? tmpdir(), `metricdeck-dashboard-ci-recovery-${process.pid}.png`)
)
const relativeScreenshotPath = relative(workspace, screenshotPath)
const screenshotDisplayPath = relativeScreenshotPath === '..'
  || relativeScreenshotPath.startsWith(`..${sep}`)
  ? `<outside-workspace>/${basename(screenshotPath)}`
  : relativeScreenshotPath
const runtimeErrors = []
let server
let context

try {
  await access(join(workspace, 'dist', 'index.html'))
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = startPreview(port)
  await waitForServer(baseUrl, server)
  context = await launchPersistentContext(userDataDir)
  monitorContext(context)

  const page = await context.newPage()
  await page.goto(baseUrl)
  await expect(page.getByTestId('dashboard-cockpit')).toBeVisible()
  await page.getByTestId('scenario-revenue-example').click()
  await expect(page.locator('.deck-main-title')).toHaveText('Northstar 收入与成本目标')

  const revenueCard = page.locator('[data-metric-id="metric-revenue"]')
  await expect(revenueCard).toBeVisible()
  await expect(revenueCard.getByTestId('kpi-display-value')).toHaveText('720,000')

  await mkdir(dirname(screenshotPath), { recursive: true })
  await page.screenshot({ path: screenshotPath, fullPage: true })
  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)

  console.log('[smoke] Production dashboard recovery passed: revenue example rendered 720,000.')
  console.log(`[smoke] Screenshot saved: ${screenshotDisplayPath}`)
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

function startPreview(port) {
  const child = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: workspace, stdio: 'ignore' }
  )
  child.on('error', error => { child.spawnError = error })
  child.on('exit', (code, signal) => {
    child.exitStatus = { code, signal }
    console.log(`[smoke] Vite preview exit: code=${code ?? 'null'} signal=${signal ?? 'null'}`)
  })
  console.log(`[smoke] Vite production preview started: pid=${child.pid ?? 'unavailable'} port=${port}`)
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
  console.log(`[smoke] Vite production preview stopped: code=${status.code ?? 'null'} signal=${status.signal ?? 'null'}`)
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (child.spawnError) throw new Error(`无法启动 Vite 生产预览：${child.spawnError.message}`)
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Vite 生产预览提前退出，代码 ${child.exitCode ?? child.signalCode}。`)
    }
    try {
      const response = await fetch(url)
      if (response.status >= 500) throw new Error(`Vite 生产预览返回 HTTP ${response.status}：${url}`)
      if (response.ok) return
    } catch (error) {
      if (error.message.startsWith('Vite 生产预览返回')) throw error
    }
    await delay(250)
  }
  throw new Error(`MetricDeck 生产预览未能在 30 秒内启动：${url}`)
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
