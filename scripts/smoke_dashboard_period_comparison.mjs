import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access, mkdir, mkdtemp } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = process.cwd()
const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  ? resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR)
  : await mkdtemp(resolve(tmpdir(), 'metricdeck-dashboard-period-comparison-'))
const screenshots = {
  values: resolve(artifactDirectory, 'comparison-values.png'),
  noData: resolve(artifactDirectory, 'comparison-no-data.png')
}
await mkdir(artifactDirectory, { recursive: true })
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

  const revenueKpi = page.locator('[data-testid="kpi-ticker-card"][data-metric-id="metric-revenue"]')
  const revenuePerOrder = page.getByTestId('derived-scorecard-derived-revenue-per-order')
  const revenuePerOrderChart = page.getByTestId('derived-chart-derived-revenue-per-order')
  await expect(revenueKpi).toBeVisible()
  await expect(revenuePerOrder).toBeVisible()
  await expect(revenuePerOrderChart).toBeVisible()

  const derivedStart = page.getByTestId('derived-date-start')
  const derivedEnd = page.getByTestId('derived-date-end')
  const toggle = page.getByTestId('dashboard-period-comparison-toggle')
  const comparison = page.getByTestId('dashboard-period-comparison')
  await expect(toggle).toBeVisible()
  await expect(comparison).not.toBeVisible()
  await toggle.click()
  await expect(comparison).toBeVisible()

  const currentStart = comparison.getByTestId('dashboard-period-current-start')
  const currentEnd = comparison.getByTestId('dashboard-period-current-end')
  const previousStart = comparison.getByTestId('dashboard-period-previous-start')
  const previousEnd = comparison.getByTestId('dashboard-period-previous-end')
  const resetPrevious = comparison.getByTestId('dashboard-period-previous-reset')

  await currentStart.fill('2026-11-01')
  await currentEnd.fill('2026-11-30')
  await expect(currentStart).toHaveValue('2026-11-01')
  await expect(currentEnd).toHaveValue('2026-11-30')
  await expect(previousStart).toHaveValue('2026-10-01')
  await expect(previousEnd).toHaveValue('2026-10-31')
  await expect(derivedStart).toHaveValue('2026-11-01')
  await expect(derivedEnd).toHaveValue('2026-11-30')
  await expect(resetPrevious).toBeDisabled()

  const revenueRow = comparison.getByTestId('dashboard-period-comparison-metric-metric-revenue')
  await expect(revenueRow).toBeVisible()
  await expectComparison(revenueRow, {
    current: '360,000 $',
    previous: '280,000 $',
    difference: '+80,000 $',
    percent: '+28.57%'
  })
  await expectComparison(comparison.getByTestId('dashboard-period-comparison-metric-metric-orders'), {
    current: '3,950 单',
    previous: '3,050 单',
    difference: '+900 单',
    percent: '+29.51%'
  })
  await expectComparison(comparison.getByTestId('dashboard-period-comparison-metric-metric-average-order-amount'), {
    current: '90.00 $ / 单',
    previous: '86.00 $ / 单',
    difference: '+4.00 $ / 单',
    percent: '+4.65%'
  })

  await currentStart.fill('2026-12-01')
  await currentEnd.fill('2026-12-14')
  await expect(previousStart).toHaveValue('2026-11-17')
  await expect(previousEnd).toHaveValue('2026-11-30')
  await expectComparison(revenueRow, {
    current: '80,000 $',
    previous: '360,000 $',
    difference: '−280,000 $',
    percent: '−77.78%'
  })
  await expect(derivedStart).toHaveValue('2026-12-01')
  await expect(derivedEnd).toHaveValue('2026-12-14')
  await expect(revenueKpi.getByTestId('kpi-display-value')).toHaveText('720,000')
  await expect(revenuePerOrder.locator('.derived-metric-value')).toHaveText('90.00 $')
  await expectTrendPoints(revenuePerOrderChart, [{ date: '2026-12-14', value: 90 }])
  const numericEvidence = {
    currentStart: await currentStart.inputValue(),
    currentEnd: await currentEnd.inputValue(),
    current: await revenueRow.getByTestId('current-value').innerText(),
    previous: await revenueRow.getByTestId('previous-value').innerText(),
    difference: await revenueRow.getByTestId('difference').innerText(),
    percent: await revenueRow.getByTestId('percent-change').innerText(),
    revenueKpi: await revenueKpi.getByTestId('kpi-display-value').innerText(),
    revenuePerOrder: await revenuePerOrder.locator('.derived-metric-value').innerText()
  }
  await page.screenshot({ path: screenshots.values, fullPage: true })

  await derivedStart.fill('2026-11-16')
  await derivedEnd.fill('2026-12-05')
  await expect(currentStart).toHaveValue('2026-11-16')
  await expect(currentEnd).toHaveValue('2026-12-05')
  await expect(previousStart).toHaveValue('2026-10-27')
  await expect(previousEnd).toHaveValue('2026-11-15')
  await expectComparison(revenueRow, {
    current: '360,000 $',
    previous: '280,000 $',
    difference: '+80,000 $',
    percent: '+28.57%'
  })
  await expect(revenueKpi.getByTestId('kpi-display-value')).toHaveText('640,000')
  await expect(revenuePerOrder.locator('.derived-metric-value')).toHaveText('91.43 $')
  await expectTrendPoints(revenuePerOrderChart, [{ date: '2026-11-30', value: 640000 / 7000 }])

  await currentStart.fill('2026-12-01')
  await currentEnd.fill('2026-12-14')
  await previousStart.fill('2026-10-01')
  await previousEnd.fill('2026-10-31')
  await expect(currentStart).toHaveValue('2026-12-01')
  await expect(currentEnd).toHaveValue('2026-12-14')
  await expect(derivedStart).toHaveValue('2026-12-01')
  await expect(derivedEnd).toHaveValue('2026-12-14')
  await expectComparison(revenueRow, {
    current: '80,000 $',
    previous: '280,000 $',
    difference: '−200,000 $',
    percent: '−71.43%'
  })
  await expect(resetPrevious).toBeEnabled()

  await toggle.click()
  await expect(comparison).not.toBeVisible()
  await expect(derivedStart).toHaveValue('2026-12-01')
  await expect(derivedEnd).toHaveValue('2026-12-14')
  await expect(revenuePerOrder.locator('.derived-metric-value')).toHaveText('90.00 $')
  await toggle.click()
  await expect(comparison).toBeVisible()
  await expect(previousStart).toHaveValue('2026-10-01')
  await expect(previousEnd).toHaveValue('2026-10-31')
  await expectComparison(revenueRow, {
    current: '80,000 $',
    previous: '280,000 $',
    difference: '−200,000 $',
    percent: '−71.43%'
  })

  await resetPrevious.click()
  await expect(previousStart).toHaveValue('2026-11-17')
  await expect(previousEnd).toHaveValue('2026-11-30')
  await expect(resetPrevious).toBeDisabled()
  await expectComparison(revenueRow, {
    current: '80,000 $',
    previous: '360,000 $',
    difference: '−280,000 $',
    percent: '−77.78%'
  })

  await previousStart.fill('2026-10-01')
  await previousEnd.fill('2026-10-01')
  await expectComparison(revenueRow, {
    current: '80,000 $',
    previous: '0 $',
    difference: '+80,000 $',
    percent: '—'
  })
  await expect(revenueRow.getByTestId('comparison-status')).toContainText('上期数值为 0')
  await expect(resetPrevious).toBeEnabled()

  await currentEnd.fill('2026-12-13')
  await expect(previousStart).toHaveValue('2026-11-18')
  await expect(previousEnd).toHaveValue('2026-11-30')
  await expect(resetPrevious).toBeDisabled()
  await expect(derivedEnd).toHaveValue('2026-12-13')
  await expectComparison(revenueRow, {
    current: '暂无数据',
    previous: '360,000 $',
    difference: '—',
    percent: '—'
  })
  await expect(revenueRow.getByTestId('comparison-status')).toContainText('本期暂无数据')
  await expectTrendPoints(revenuePerOrderChart, [])

  await currentStart.fill('2027-02-01')
  await currentEnd.fill('2027-02-28')
  await expect(previousStart).toHaveValue('2027-01-01')
  await expect(previousEnd).toHaveValue('2027-01-31')
  await expect(derivedStart).toHaveValue('2027-02-01')
  await expect(derivedEnd).toHaveValue('2027-02-28')
  await expectComparison(revenueRow, {
    current: '暂无数据',
    previous: '暂无数据',
    difference: '—',
    percent: '—'
  })
  await expect(revenueRow.getByTestId('comparison-status')).toContainText('本期和上期均暂无数据')
  await expectTrendPoints(revenuePerOrderChart, [])
  const noDataEvidence = {
    current: await revenueRow.getByTestId('current-value').innerText(),
    previous: await revenueRow.getByTestId('previous-value').innerText(),
    status: await revenueRow.getByTestId('comparison-status').innerText()
  }
  await page.screenshot({ path: screenshots.noData, fullPage: true })

  await previousStart.fill('2026-11-01')
  await previousEnd.fill('2026-11-30')
  await expectComparison(revenueRow, {
    current: '暂无数据',
    previous: '360,000 $',
    difference: '—',
    percent: '—'
  })
  await expect(revenueRow.getByTestId('comparison-status')).toContainText('本期暂无数据')
  await page.getByTestId('scenario-finance').click()
  await waitForStoredDashboard(page, 'finance')
  await expect(currentStart).toHaveValue('2026-11-01')
  await expect(currentEnd).toHaveValue('2026-11-30')
  await expect(previousStart).toHaveValue('2026-10-01')
  await expect(previousEnd).toHaveValue('2026-10-31')

  const financeRow = comparison.getByTestId('dashboard-period-comparison-metric-finance-average-order-amount')
  await expect(financeRow).toBeVisible()
  await expect(financeRow.getByTestId('current-value')).not.toHaveText('暂无数据')
  const financeUndatedRow = comparison.getByTestId('dashboard-period-comparison-metric-metric-0')
  await expect(financeUndatedRow).toBeVisible()
  await expect(financeUndatedRow.getByTestId('comparison-status')).toContainText('日期观测')
  await expectComparison(financeUndatedRow, {
    current: '暂无数据',
    previous: '暂无数据',
    difference: '—',
    percent: '—'
  })

  await page.getByTestId('scenario-revenue-example').click()
  await waitForStoredDashboard(page, 'revenue-example')
  await expect(currentStart).toHaveValue('2027-02-01')
  await expect(currentEnd).toHaveValue('2027-02-28')
  await expect(previousStart).toHaveValue('2026-11-01')
  await expect(previousEnd).toHaveValue('2026-11-30')
  await expect(derivedStart).toHaveValue('2027-02-01')
  await expect(derivedEnd).toHaveValue('2027-02-28')

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  console.log(`[烟测] 固定日期实际数值：${JSON.stringify(numericEvidence)}`)
  console.log(`[烟测] 无数据实际状态：${JSON.stringify(noDataEvidence)}`)
  console.log(`[烟测] 成功数值页截图：${screenshots.values}`)
  console.log(`[烟测] 无数据页截图：${screenshots.noData}`)
  console.log('[烟测] 看板周期对比通过：开关保留筛选、日期联动、自定义周期、手动上期和自动重置正常。')
  console.log('[烟测] 月份边界、场景独立周期及切回后筛选恢复通过。')
  console.log('[烟测] 求和、计数、均值、累计增量、派生趋势、零基准、缺数状态、浏览器错误及 HTTP 5xx 检查通过。')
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

async function expectTrendPoints(chart, expected) {
  const points = chart.locator('svg circle[data-date][data-value]')
  await expect(points).toHaveCount(expected.length)
  for (const [index, point] of expected.entries()) {
    const circle = points.nth(index)
    await expect(circle).toHaveAttribute('data-date', point.date)
    const value = Number(await circle.getAttribute('data-value'))
    expect(value).toBeCloseTo(point.value, 2)
  }
}
