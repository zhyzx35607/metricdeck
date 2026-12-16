import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { constants, createWriteStream } from 'node:fs'
import { access, mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const workspace = process.cwd()
const options = parseArguments(process.argv.slice(2))
const artifactDirectory = options.artifactsDirectory
  ? resolve(workspace, options.artifactsDirectory)
  : await mkdtemp(resolve(tmpdir(), 'metricdeck-date-period-comparison-'))
const screenshotDirectory = resolve(artifactDirectory, 'screenshots')
const resultPath = resolve(artifactDirectory, 'result.json')
const browserErrorsPath = resolve(artifactDirectory, 'browser-errors.json')
const viteLogPath = resolve(artifactDirectory, 'vite.log')
const dashboardStorageKey = 'metricdeck.business-event-dashboard.v1'
const derivedMetricStorageKey = 'metricdeck.derived-metrics.v1'
const derivedDateRangeStorageKey = 'metricdeck.derived-date-ranges.v1'
const comparisonPreviousRangesStorageKey = 'metricdeck.metric-comparison-previous-ranges.v1'
const derivedMetricId = 'revenue-snapshot'

const observations = [
  { date: '2026-03-25', value: 0 },
  { date: '2026-03-26', value: 140000 },
  { date: '2026-03-27', value: 145000 },
  { date: '2026-03-28', value: 150000 },
  { date: '2026-03-29', value: 165000 },
  { date: '2026-03-30', value: 150000 },
  { date: '2026-03-31', value: 170000 },
  { date: '2026-04-01', value: 180000 },
  { date: '2026-04-02', value: 220000 }
]

await mkdir(screenshotDirectory, { recursive: true })

let server
let browser
let context
let page
let baseUrl
let testFailure
let failureScreenshotPath
let viteLogStream
let chromium
let expect
const browserErrors = { console: [], page: [], http5xx: [] }

try {
  if (process.env.METRICDECK_BASE_URL) {
    throw new Error('此烟测始终启动本地 Vite preview，不支持 METRICDECK_BASE_URL')
  }

  if (options.bootstrap) {
    await runCommand('npm', ['ci'])
    await runCommand('npm', ['run', 'build'])
  }

  const playwright = await import('@playwright/test')
  chromium = playwright.chromium
  expect = playwright.expect
  const launchOptions = { headless: true }
  launchOptions.executablePath = process.env.METRICDECK_CHROMIUM_PATH
    ? resolve(workspace, process.env.METRICDECK_CHROMIUM_PATH)
    : chromium.executablePath()
  try {
    await access(launchOptions.executablePath, constants.X_OK)
  } catch {
    throw new Error(`找不到可执行 Chromium：${launchOptions.executablePath}。设置 METRICDECK_CHROMIUM_PATH 指向已有浏览器，或运行 npx playwright install chromium。此烟测不会自动下载浏览器。`)
  }

  const port = await reservePort()
  baseUrl = `http://127.0.0.1:${port}`
  viteLogStream = createWriteStream(viteLogPath)
  server = spawn(
    process.execPath,
    [resolve(workspace, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: workspace, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  server.on('error', error => { server.spawnError = error })
  server.stdout.pipe(viteLogStream, { end: false })
  server.stderr.pipe(viteLogStream, { end: false })
  await waitForServer(baseUrl, server)

  browser = await chromium.launch(launchOptions)
  context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  page = await context.newPage()
  await page.clock.install({ time: new Date('2026-04-05T12:00:00Z') })
  monitorPage(page, browserErrors)

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  await page.getByTestId('scenario-revenue-example').click()
  await expect.poll(() => page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    return saved?.id === 'revenue-example' && Array.isArray(saved.kpis)
  }, dashboardStorageKey)).toBe(true)

  await page.evaluate(({ dashboardStorageKey, derivedMetricStorageKey, derivedDateRangeStorageKey, comparisonPreviousRangesStorageKey, observations, derivedMetricId }) => {
    const dataset = JSON.parse(localStorage.getItem(dashboardStorageKey) ?? 'null')
    const metric = dataset?.kpis?.find(item => item.id === 'metric-revenue')
    if (!metric) throw new Error('收入场景快照中缺少 metric-revenue')
    metric.aggregation = 'sum'
    metric.cumulative = false
    metric.observations = observations
    metric.value = observations.at(-1).value
    localStorage.setItem(dashboardStorageKey, JSON.stringify(dataset))
    localStorage.setItem(derivedMetricStorageKey, JSON.stringify([{
      id: derivedMetricId,
      label: '收入快照',
      formula: '{metric-revenue}',
      format: 'currency',
      scenarioId: 'revenue-example'
    }]))
    localStorage.removeItem(derivedDateRangeStorageKey)
    localStorage.removeItem(comparisonPreviousRangesStorageKey)
  }, { dashboardStorageKey, derivedMetricStorageKey, derivedDateRangeStorageKey, comparisonPreviousRangesStorageKey, observations, derivedMetricId })
  await page.reload({ waitUntil: 'domcontentloaded' })

  const derivedMetric = page.getByTestId(`derived-scorecard-${derivedMetricId}`)
  const derivedChart = page.getByTestId(`derived-chart-${derivedMetricId}`)
  await expect(derivedMetric).toBeVisible()
  await expect(page.getByTestId('derived-date-start')).toHaveValue('')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('')
  await assertDerivedMetric(derivedMetric, derivedChart, {
    value: 220000,
    observations: observations.map(({ date, value }) => [date, value])
  })
  await page.screenshot({ path: resolve(screenshotDirectory, 'dashboard-default.png'), fullPage: true })

  await setDerivedDateRange(page, '2026-03-26', '2026-03-29')
  await assertDerivedMetric(derivedMetric, derivedChart, {
    value: 165000,
    observations: [
      ['2026-03-26', 140000],
      ['2026-03-27', 145000],
      ['2026-03-28', 150000],
      ['2026-03-29', 165000]
    ]
  })
  await page.screenshot({ path: resolve(screenshotDirectory, 'dashboard-range-selected.png'), fullPage: true })

  await page.getByTestId('derived-date-clear').click()
  await expect(page.getByTestId('derived-date-start')).toHaveValue('')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('')
  await assertDerivedMetric(derivedMetric, derivedChart, {
    value: 220000,
    observations: observations.map(({ date, value }) => [date, value])
  })
  await page.screenshot({ path: resolve(screenshotDirectory, 'dashboard-default-restored.png'), fullPage: true })

  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const dialog = page.getByTestId('metric-detail-dialog')
  await expect(dialog).toBeVisible()
  const comparison = dialog.getByTestId('metric-comparison-panel')
  await expect(comparison).toBeVisible()

  await assertRange(comparison, {
    currentStart: '2026-03-27',
    currentEnd: '2026-04-02',
    previousStart: '2026-03-20',
    previousEnd: '2026-03-26'
  })
  await assertMetricNumber(comparison.getByTestId('comparison-current-value'), 1180000)
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 140000)
  await expect(comparison.getByTestId('comparison-current-period')).toHaveText('2026-03-27 至 2026-04-02')
  await expect(comparison.getByTestId('comparison-previous-period')).toHaveText('2026-03-20 至 2026-03-26')
  await page.screenshot({ path: resolve(screenshotDirectory, 'period-comparison-default.png'), fullPage: true })

  await setCurrentRange(comparison, '2026-03-30', '2026-04-02')
  await assertRange(comparison, {
    currentStart: '2026-03-30',
    currentEnd: '2026-04-02',
    previousStart: '2026-03-26',
    previousEnd: '2026-03-29'
  })
  await assertMetricNumber(comparison.getByTestId('comparison-current-value'), 720000)
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 600000)
  await assertMetricNumber(comparison.getByTestId('comparison-difference'), 120000)
  await expect(comparison.getByTestId('comparison-change')).toContainText(/\+20(?:\.0+)?%/)
  await expect(comparison.getByTestId('comparison-current-period')).toHaveText('2026-03-30 至 2026-04-02')
  await expect(comparison.getByTestId('comparison-previous-period')).toHaveText('2026-03-26 至 2026-03-29')
  await page.screenshot({ path: resolve(screenshotDirectory, 'period-comparison-range-changed.png'), fullPage: true })

  await setPreviousRange(comparison, '2026-03-28', '2026-03-29')
  await assertRange(comparison, {
    currentStart: '2026-03-30',
    currentEnd: '2026-04-02',
    previousStart: '2026-03-28',
    previousEnd: '2026-03-29'
  })
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 315000)
  await comparison.getByTestId('comparison-previous-reset').click()
  await assertRange(comparison, {
    currentStart: '2026-03-30',
    currentEnd: '2026-04-02',
    previousStart: '2026-03-26',
    previousEnd: '2026-03-29'
  })
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 600000)

  await setPreviousRange(comparison, '2026-03-25', '2026-03-25')
  await assertRange(comparison, {
    currentStart: '2026-03-30',
    currentEnd: '2026-04-02',
    previousStart: '2026-03-25',
    previousEnd: '2026-03-25'
  })
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 0)
  await expect(comparison.getByTestId('comparison-status')).toHaveText('上期数值为 0，无法计算变化比例。')
  await page.screenshot({ path: resolve(screenshotDirectory, 'previous-zero-period.png'), fullPage: true })
  await comparison.getByTestId('comparison-previous-reset').click()
  await assertRange(comparison, {
    currentStart: '2026-03-30',
    currentEnd: '2026-04-02',
    previousStart: '2026-03-26',
    previousEnd: '2026-03-29'
  })
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 600000)

  await setCurrentRange(comparison, '2026-04-03', '2026-04-04')
  await assertRange(comparison, {
    currentStart: '2026-04-03',
    currentEnd: '2026-04-04',
    previousStart: '2026-04-01',
    previousEnd: '2026-04-02'
  })
  await expect(comparison.getByTestId('comparison-current-value')).toHaveText('暂无数据')
  await expect(comparison.getByTestId('comparison-previous-value')).toContainText('400,000')
  await expect(comparison.getByTestId('comparison-status')).toHaveText('本期暂无数据，无法计算变化比例。')
  await expect(comparison.getByTestId('comparison-current-coverage-days')).toHaveText('已记录 0 / 2 天')
  await expect(comparison.getByTestId('comparison-current-coverage-values')).toHaveText('有效值 0 条 · 缺失值 0 条')
  await page.screenshot({ path: resolve(screenshotDirectory, 'empty-current-period.png'), fullPage: true })

  await page.getByTestId('metric-detail-close').click()
  await expect(derivedMetric).toBeVisible()
  await setDerivedDateRange(page, '2026-04-03', '2026-04-04')
  await expect(derivedMetric.locator('.derived-metric-value')).toContainText('—')
  await expect(derivedChart.locator('circle[data-date]')).toHaveCount(0)
  await page.screenshot({ path: resolve(screenshotDirectory, 'derived-empty-range.png'), fullPage: true })

  await page.getByTestId('derived-date-clear').click()
  await expect(page.getByTestId('derived-date-start')).toHaveValue('')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('')
  await assertDerivedMetric(derivedMetric, derivedChart, {
    value: 220000,
    observations: observations.map(({ date, value }) => [date, value])
  })
  await page.screenshot({ path: resolve(screenshotDirectory, 'dashboard-default-restored-after-comparison.png'), fullPage: true })

  assert.deepEqual(browserErrors, { console: [], page: [], http5xx: [] }, `浏览器错误日志：${JSON.stringify(browserErrors, null, 2)}`)
  await writeJson(browserErrorsPath, browserErrors)
  await writeJson(resultPath, {
    status: 'passed',
    dataClassification: '仅使用本地合成样例数据，不包含用户数据',
    baseUrl,
    serverStartedBySmoke: Boolean(server),
    screenshots: [
      resolve(screenshotDirectory, 'dashboard-default.png'),
      resolve(screenshotDirectory, 'dashboard-range-selected.png'),
      resolve(screenshotDirectory, 'dashboard-default-restored.png'),
      resolve(screenshotDirectory, 'period-comparison-default.png'),
      resolve(screenshotDirectory, 'period-comparison-range-changed.png'),
      resolve(screenshotDirectory, 'previous-zero-period.png'),
      resolve(screenshotDirectory, 'empty-current-period.png'),
      resolve(screenshotDirectory, 'derived-empty-range.png'),
      resolve(screenshotDirectory, 'dashboard-default-restored-after-comparison.png')
    ],
    checks: [
      '默认看板日期范围为空且合成指标值为 220,000',
      '切换看板日期范围后指标变为 165,000，清除范围后恢复 220,000',
      '默认本期与上一等长周期日期分别为 2026-03-27 至 2026-04-02、2026-03-20 至 2026-03-26',
      '跨月本期 720,000、相邻上期 600,000、差额 120,000、变化比例 +20%',
      '自定义上期范围求值后恢复等长相邻周期',
      '上期数值为 0 时显示对应中文提示',
      '本期无观测时显示暂无数据、状态提示及覆盖统计',
      '派生指标空范围显示无值且不绘制趋势点',
      '清除派生指标日期范围后恢复全部九个合成趋势点及最新快照',
      '浏览器 console.error、pageerror 与 HTTP 5xx'
    ],
    browserErrors
  })
  console.log(`日期区间对比烟测通过。工件目录：${artifactDirectory}`)
} catch (error) {
  testFailure = error
  if (page && !page.isClosed()) {
    try {
      failureScreenshotPath = resolve(screenshotDirectory, 'failure.png')
      await page.screenshot({ path: failureScreenshotPath, fullPage: true })
    } catch {
      failureScreenshotPath = null
      // The browser may already be closing after a launch or navigation failure.
    }
  }
  await writeJson(browserErrorsPath, browserErrors)
  await writeJson(resultPath, {
    status: 'failed',
    baseUrl: baseUrl ?? null,
    serverStartedBySmoke: Boolean(server),
    ...(failureScreenshotPath ? { screenshot: failureScreenshotPath } : {}),
    error: error instanceof Error ? error.stack ?? error.message : String(error),
    browserErrors
  })
  throw error
} finally {
  await context?.close()
  await browser?.close()
  await stopServer(server)
  if (viteLogStream) {
    const logClosed = once(viteLogStream, 'close')
    viteLogStream.end()
    await logClosed
  }
  assert.ok(!server || server.exitCode !== null || server.signalCode !== null, '烟测启动的 Vite 子进程没有退出')
  if (testFailure) console.error(`烟测工件保留在 ${artifactDirectory}`)
}

function parseArguments(args) {
  const options = { bootstrap: false, artifactsDirectory: null }
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === '--help' || args[index] === '-h') {
      console.log('Usage: node scripts/smoke_date_period_comparison.mjs [--bootstrap] [--artifacts-dir <path>]')
      process.exit(0)
    }
    if (args[index] === '--bootstrap') {
      options.bootstrap = true
      continue
    }
    if (args[index] === '--artifacts-dir') {
      const directory = args[index + 1]
      if (!directory || directory.startsWith('--')) throw new Error('--artifacts-dir 需要一个目录路径')
      options.artifactsDirectory = directory
      index += 1
      continue
    }
    throw new Error(`未知参数：${args[index]}`)
  }
  return options
}

async function runCommand(command, args) {
  await new Promise((resolveCommand, rejectCommand) => {
    const child = spawn(command, args, { cwd: workspace, stdio: 'inherit' })
    child.on('error', rejectCommand)
    child.on('exit', (code, signal) => {
      if (code === 0) resolveCommand()
      else rejectCommand(new Error(`${command} ${args.join(' ')} 退出，代码 ${code ?? signal}`))
    })
  })
}

async function reservePort() {
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object', '无法预留 Vite 端口')
  await new Promise((resolveClose, rejectClose) => reservation.close(error => error ? rejectClose(error) : resolveClose()))
  return address.port
}

async function isMetricDeckServer(url) {
  try {
    const response = await fetch(url)
    if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return false
    const document = await response.text()
    return document.includes('<title>MetricDeck · 指标工作台</title>') && document.includes('<div id="app"></div>')
  } catch {
    return false
  }
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (child.spawnError) throw new Error(`无法启动 Vite preview：${child.spawnError.message}`)
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Vite preview 提前退出，代码 ${child.exitCode ?? child.signalCode}`)
    }
    if (await isMetricDeckServer(url)) return
    await delay(250)
  }
  throw new Error(`MetricDeck preview 未能在 30 秒内启动：${url}`)
}

function monitorPage(page, errors) {
  page.on('console', message => {
    if (message.type() === 'error') errors.console.push(message.text())
  })
  page.on('pageerror', error => errors.page.push(error.stack ?? error.message))
  page.on('response', response => {
    if (response.status() >= 500) errors.http5xx.push({ status: response.status(), url: response.url() })
  })
}

async function setCurrentRange(comparison, startDate, endDate) {
  await comparison.getByTestId('comparison-current-start').fill(startDate)
  await comparison.getByTestId('comparison-current-end').fill(endDate)
}

async function setPreviousRange(comparison, startDate, endDate) {
  await comparison.getByTestId('comparison-previous-start').fill(startDate)
  await comparison.getByTestId('comparison-previous-end').fill(endDate)
}

async function setDerivedDateRange(page, startDate, endDate) {
  await page.getByTestId('derived-date-start').fill(startDate)
  await page.getByTestId('derived-date-end').fill(endDate)
  await expect(page.getByTestId('derived-date-start')).toHaveValue(startDate)
  await expect(page.getByTestId('derived-date-end')).toHaveValue(endDate)
}

async function assertDerivedMetric(metric, chart, { value, observations: expectedObservations }) {
  await assertMetricNumber(metric.locator('.derived-metric-value'), value)
  const points = chart.locator('circle[data-date]')
  await expect(points).toHaveCount(expectedObservations.length)
  for (const [index, [date, pointValue]] of expectedObservations.entries()) {
    await expect(points.nth(index)).toHaveAttribute('data-date', date)
    await expect(points.nth(index)).toHaveAttribute('data-value', String(pointValue))
  }
}

async function assertRange(comparison, { currentStart, currentEnd, previousStart, previousEnd }) {
  await expect(comparison.getByTestId('comparison-current-start')).toHaveValue(currentStart)
  await expect(comparison.getByTestId('comparison-current-end')).toHaveValue(currentEnd)
  await expect(comparison.getByTestId('comparison-previous-start')).toHaveValue(previousStart)
  await expect(comparison.getByTestId('comparison-previous-end')).toHaveValue(previousEnd)
}

async function assertMetricNumber(locator, expected) {
  await expect.poll(async () => {
    const text = await locator.innerText()
    const number = text.replaceAll(',', '').match(/[+-]?\d+(?:\.\d+)?/)?.[0]
    return number === undefined ? null : Number(number)
  }).toBe(expected)
}

async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true })
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`)
}

async function stopServer(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  if (await Promise.race([exited.then(() => true), delay(2_000).then(() => false)])) return
  const forcedExit = once(child, 'exit')
  child.kill('SIGKILL')
  await forcedExit
}
