import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from '@playwright/test'

const workspace = process.cwd()
const baseUrl = process.env.METRICDECK_BASE_URL ?? 'http://127.0.0.1:5192'
const screenshotsPath = resolve(process.env.TMPDIR ?? tmpdir(), 'metricdeck-change-drivers-smoke')
const csvPath = resolve(workspace, 'public/examples/change-drivers-sales.csv')
const server = await existingServer(baseUrl) ? null : spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', new URL(baseUrl).port || '5192', '--strictPort'],
  { cwd: workspace, stdio: 'ignore' }
)
let browser
let serverSpawnError = null
server?.on('error', error => { serverSpawnError = error })

try {
  await waitForServer(baseUrl, server, () => serverSpawnError)
  await mkdir(screenshotsPath, { recursive: true })
  const launchOptions = { headless: true }
  if (process.env.METRICDECK_CHROMIUM_PATH) launchOptions.executablePath = process.env.METRICDECK_CHROMIUM_PATH
  browser = await chromium.launch(launchOptions)
  const page = await browser.newPage()
  const consoleErrors = []
  const pageErrors = []
  const httpErrors = []
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', error => pageErrors.push(error.message))
  page.on('response', response => {
    if (response.status() >= 500) httpErrors.push(`${response.status()} ${response.url()}`)
  })

  await page.goto(baseUrl)
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(csvPath)
  await page.getByTestId('csv-date-column').selectOption('日期')
  await page.getByTestId('csv-measure-销售额').check()
  await page.getByTestId('csv-aggregation').selectOption('sum')
  await page.getByTestId('period-comparison-open').click()

  const comparison = page.getByTestId('period-comparison')
  await comparison.waitFor({ state: 'visible' })
  await page.getByTestId('period-current-start').fill('2026-03-08')
  await page.getByTestId('period-current-end').fill('2026-03-14')
  await page.getByTestId('period-previous-start').fill('2026-03-01')
  await page.getByTestId('period-previous-end').fill('2026-03-07')
  await page.getByTestId('period-dimension').selectOption('渠道')

  assert.equal(parseDisplayedNumber(await page.getByTestId('period-current-total').innerText()), 680)
  assert.equal(parseDisplayedNumber(await page.getByTestId('period-previous-total').innerText()), 580)
  assert.equal(parseDisplayedNumber(await page.getByTestId('period-change').innerText()), 100)
  const expectedChannels = new Map([['线上商城', 120], ['直营网点', -50], ['合作伙伴', 30]])
  for (const [channel, change] of expectedChannels) {
    const row = page.getByTestId(`period-group-${channel}`)
    assert.equal(parseDisplayedNumber(await row.locator('td').nth(2).innerText()), change, `${channel} change`)
  }
  await page.screenshot({ path: resolve(screenshotsPath, 'period-comparison.png'), fullPage: true })

  await page.getByTestId('period-change-drivers-open').click()
  const drivers = page.getByTestId('period-change-drivers')
  await drivers.waitFor({ state: 'visible' })
  assert.equal(await drivers.locator('.reconciliation-match').count(), 1)
  for (const [channel, change] of expectedChannels) {
    const row = page.getByTestId(`change-driver-group-${channel}`)
    assert.equal(parseDisplayedNumber(await row.locator('strong').nth(1).innerText()), change, `${channel} driver`)
  }
  await page.screenshot({ path: resolve(screenshotsPath, 'change-drivers.png'), fullPage: true })
  await page.getByTestId('change-driver-open-线上商城').click()
  const detail = page.getByTestId('period-change-driver-detail')
  await detail.waitFor({ state: 'visible' })
  assert.equal(await detail.locator('[data-testid^="period-change-driver-record-"]').count(), 14)
  assert.match(await detail.innerText(), /2026-03-08/)
  assert.match(await detail.innerText(), /2026-03-01/)
  await page.screenshot({ path: resolve(screenshotsPath, 'channel-drill-in.png'), fullPage: true })
  await page.getByTestId('period-change-driver-back').click()
  assert.equal(await page.getByTestId('change-driver-group-线上商城').count(), 1)
  assert.equal(await drivers.locator('.reconciliation-match').count(), 1)
  for (const [channel, change] of expectedChannels) {
    const row = page.getByTestId(`change-driver-group-${channel}`)
    assert.equal(parseDisplayedNumber(await row.locator('strong').nth(1).innerText()), change, `${channel} driver after drill-in`)
  }

  await page.getByTestId('period-change-drivers-close').click()
  assert.equal(await drivers.count(), 0)
  await comparison.waitFor({ state: 'visible' })

  await page.getByTestId('period-dimension').selectOption('地区')
  assert.equal(parseDisplayedNumber(await page.getByTestId('period-current-total').innerText()), 680)
  assert.equal(parseDisplayedNumber(await page.getByTestId('period-previous-total').innerText()), 580)
  assert.equal(parseDisplayedNumber(await page.getByTestId('period-change').innerText()), 100)
  assert.equal(await page.getByTestId('period-group-华东').count(), 1)
  await page.getByTestId('period-change-drivers-open').click()
  await drivers.waitFor({ state: 'visible' })
  assert.match(await drivers.innerText(), /变化来源 · 地区/)
  assert.equal(await page.getByTestId('change-driver-group-华南').count(), 1)
  await page.screenshot({ path: resolve(screenshotsPath, 'dimension-switch.png'), fullPage: true })
  await page.getByTestId('period-change-drivers-close').click()
  await page.getByTestId('period-dimension').selectOption('渠道')

  await page.getByTestId('period-current-start').fill('2026-03-04')
  await page.getByTestId('period-current-end').fill('2026-03-04')
  await page.getByTestId('period-previous-start').fill('2026-03-01')
  await page.getByTestId('period-previous-end').fill('2026-03-01')
  assert.equal(parseDisplayedNumber(await page.getByTestId('period-change').innerText()), 0)
  const zeroNetChanges = new Map([['线上商城', 1], ['直营网点', -1], ['合作伙伴', 0]])
  for (const [channel, change] of zeroNetChanges) {
    const row = page.getByTestId(`period-group-${channel}`)
    assert.equal(parseDisplayedNumber(await row.locator('td').nth(2).innerText()), change, `${channel} zero-net change`)
  }
  await page.getByTestId('period-change-drivers-open').click()
  await drivers.waitFor({ state: 'visible' })
  assert.equal(await drivers.locator('.reconciliation-match').count(), 1)
  for (const [channel, change] of zeroNetChanges) {
    const row = page.getByTestId(`change-driver-group-${channel}`)
    assert.equal(parseDisplayedNumber(await row.locator('strong').nth(1).innerText()), change, `${channel} zero-net driver`)
  }
  await page.screenshot({ path: resolve(screenshotsPath, 'zero-net-drivers.png'), fullPage: true })
  await page.getByTestId('period-change-drivers-close').click()
  await comparison.waitFor({ state: 'visible' })
  await page.screenshot({ path: resolve(screenshotsPath, 'zero-net-comparison.png'), fullPage: true })

  await page.getByTestId('csv-aggregation').selectOption('average')
  assert.match(await page.getByTestId('period-aggregation').innerText(), /均值/)
  assert.equal(await page.getByTestId('period-change-drivers-open').count(), 0)
  assert.equal(await page.getByTestId('period-change-drivers-unavailable').count(), 1)
  await page.screenshot({ path: resolve(screenshotsPath, 'average-unsupported.png'), fullPage: true })

  assert.deepEqual(consoleErrors, [], `Browser console errors: ${consoleErrors.join('; ')}`)
  assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`)
  assert.deepEqual(httpErrors, [], `HTTP 5xx responses: ${httpErrors.join('; ')}`)
  console.log('Change drivers smoke passed: +120/−50/+30 reconcile to +100; group detail/back, zero-net, and average handling verified.')
  console.log(`Screenshots: ${screenshotsPath}`)
  await page.context().close()
} finally {
  await browser?.close()
  await stopServer(server)
}

function parseDisplayedNumber(text) {
  const match = text.trim().replace(/[−–]/g, '-').match(/[+-]?\s*\d[\d,]*(?:\.\d+)?/)
  const value = Number(match?.[0].replace(/[\s,]/g, ''))
  assert.ok(Number.isFinite(value), `Expected a numeric value, received "${text}"`)
  return value
}

async function existingServer(url) {
  try {
    return (await fetch(url)).ok
  } catch {
    return false
  }
}

async function waitForServer(url, child, getSpawnError) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    const spawnError = getSpawnError()
    if (spawnError) throw new Error(`Vite could not be started: ${spawnError.message}`)
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`Vite exited before becoming ready (code ${child.exitCode}).`)
    }
    if (child?.signalCode) throw new Error(`Vite exited before becoming ready (signal ${child.signalCode}).`)
    if (await existingServer(url)) return
    await delay(250)
  }
  throw new Error(`MetricDeck did not start at ${url} within 30 seconds.`)
}

async function stopServer(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const gracefulExit = new Promise(resolveExit => child.once('exit', resolveExit))
  child.kill('SIGTERM')
  const exited = await Promise.race([gracefulExit.then(() => true), delay(2_000).then(() => false)])
  if (exited || child.exitCode !== null || child.signalCode !== null) return

  const forcedExit = new Promise(resolveExit => child.once('exit', resolveExit))
  child.kill('SIGKILL')
  await Promise.race([forcedExit, delay(2_000)])
}
