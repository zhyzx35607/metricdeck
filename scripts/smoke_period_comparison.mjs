import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createWriteStream } from 'node:fs'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = process.cwd()
const baseUrl = process.env.METRICDECK_BASE_URL ?? 'http://127.0.0.1:5191'
const artifactDirectory = await mkdtemp(resolve(tmpdir(), 'metricdeck-period-comparison-'))
const fixturePath = resolve(artifactDirectory, 'fixture.json')
const browserLogPath = resolve(artifactDirectory, 'browser-errors.json')
const resultPath = resolve(artifactDirectory, 'result.json')
const dashboardStorageKey = 'metricdeck.business-event-dashboard.v1'
const derivedDateRangeStorageKey = 'metricdeck.derived-date-ranges.v1'
const derivedMetricStorageKey = 'metricdeck.derived-metrics.v1'
const goalStorageKey = 'metricdeck.metric-goals.v1'
const fixture = {
  dashboardStorageKey,
  derivedDateRangeStorageKey,
  derivedMetricStorageKey,
  derivedMetricDefinitions: [{
    id: 'smoke-revenue-copy',
    label: '烟测收入筛选',
    formula: '{metric-revenue}',
    format: 'currency',
    scenarioId: 'revenue-example'
  }],
  cases: {
    baseline: {
      previousValues: [10, 10, 10, 10, 10, 10, 40],
      currentValues: [10, 10, 10, 10, 10, 10, 60]
    },
    zeroBaseline: {
      previousValues: [0, 0, 0, 0, 0, 0, 0],
      currentValues: [10, 10, 10, 10, 10, 10, 10]
    },
    missingPrevious: {
      previousValues: [null, null, null, null, null, null, null],
      currentValues: [10, 10, 10, 10, 10, 10, 10]
    }
  }
}
await writeFile(fixturePath, `${JSON.stringify(fixture, null, 2)}\n`)

const port = new URL(baseUrl).port || '5191'
const serverAlreadyRunning = await existingServer(baseUrl)
const server = serverAlreadyRunning ? null : spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', port, '--strictPort'],
  { cwd: workspace, stdio: ['ignore', 'pipe', 'pipe'] }
)
const viteLogStream = createWriteStream(resolve(artifactDirectory, 'vite.log'))
if (!server) viteLogStream.write(`Using existing server at ${baseUrl}\n`)
server?.stdout.pipe(viteLogStream, { end: false })
server?.stderr.pipe(viteLogStream, { end: false })

let browser
let context
let page
let testFailure
const browserErrors = { console: [], page: [], http5xx: [] }

try {
  await waitForServer(baseUrl, server)
  const launchOptions = { headless: true }
  if (process.env.METRICDECK_CHROMIUM_PATH) launchOptions.executablePath = process.env.METRICDECK_CHROMIUM_PATH
  browser = await chromium.launch(launchOptions)
  context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  page.on('console', message => {
    if (message.type() === 'error') browserErrors.console.push(message.text())
  })
  page.on('pageerror', error => browserErrors.page.push(error.stack ?? error.message))
  page.on('response', response => {
    if (response.status() >= 500) browserErrors.http5xx.push({ status: response.status(), url: response.url() })
  })

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('scenario-revenue-example').click()
  await expect.poll(async () => page.evaluate(key => {
    const saved = JSON.parse(localStorage.getItem(key) ?? 'null')
    return saved?.id === 'revenue-example' && Array.isArray(saved.kpis)
  }, dashboardStorageKey)).toBe(true)
  await delay(450)
  await replaceMetricFixture(page, fixture, 'baseline')
  await page.reload()

  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const dialog = page.getByTestId('metric-detail-dialog')
  await expect(dialog).toBeVisible()
  const comparison = dialog.getByTestId('metric-comparison-panel')
  await expect(comparison).toBeVisible()

  await assertRange(comparison, {
    currentStart: '2026-12-08',
    currentEnd: '2026-12-14',
    previousStart: '2026-12-01',
    previousEnd: '2026-12-07'
  })
  await assertPeriodLabels(comparison, '2026-12-08', '2026-12-14', '2026-12-01', '2026-12-07')
  await assertMetricNumber(comparison.getByTestId('comparison-current-value'), 120)
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 100)
  await assertMetricNumber(comparison.getByTestId('comparison-difference'), 20)
  await expect(comparison.getByTestId('comparison-change')).toContainText(/\+20(?:\.0+)?%/)
  await expect(comparison.getByTestId('comparison-current-coverage-days')).toHaveText('已记录 7 / 7 天')
  await expect(comparison.getByTestId('comparison-current-coverage-values')).toHaveText('有效值 7 条 · 缺失值 0 条')
  await expect(comparison.getByTestId('comparison-previous-coverage-days')).toHaveText('已记录 7 / 7 天')
  await expect(comparison.getByTestId('comparison-previous-coverage-values')).toHaveText('有效值 7 条 · 缺失值 0 条')

  await setPreviousRange(comparison, '2026-12-03', '2026-12-04')
  await assertRange(comparison, {
    currentStart: '2026-12-08',
    currentEnd: '2026-12-14',
    previousStart: '2026-12-03',
    previousEnd: '2026-12-04'
  })
  await assertPeriodLabels(comparison, '2026-12-08', '2026-12-14', '2026-12-03', '2026-12-04')
  await assertMetricNumber(comparison.getByTestId('comparison-current-value'), 120)
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 20)
  await assertMetricNumber(comparison.getByTestId('comparison-difference'), 100)
  await expect(comparison.getByTestId('comparison-change')).toContainText(/\+500(?:\.0+)?%/)
  await page.reload()
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const restoredCustomComparison = page.getByTestId('metric-detail-dialog').getByTestId('metric-comparison-panel')
  await assertRange(restoredCustomComparison, {
    currentStart: '2026-12-08',
    currentEnd: '2026-12-14',
    previousStart: '2026-12-03',
    previousEnd: '2026-12-04'
  })
  await assertMetricNumber(restoredCustomComparison.getByTestId('comparison-previous-value'), 20)
  await restoredCustomComparison.getByTestId('comparison-previous-reset').click()
  await assertRange(restoredCustomComparison, {
    currentStart: '2026-12-08',
    currentEnd: '2026-12-14',
    previousStart: '2026-12-01',
    previousEnd: '2026-12-07'
  })
  await assertMetricNumber(restoredCustomComparison.getByTestId('comparison-previous-value'), 100)
  await assertDerivedRange(page, '2026-12-08', '2026-12-14')

  await page.getByTestId('derived-date-start').fill('2026-12-07')
  await page.getByTestId('derived-date-end').fill('2026-12-13')
  await assertRange(comparison, {
    currentStart: '2026-12-07',
    currentEnd: '2026-12-13',
    previousStart: '2026-11-30',
    previousEnd: '2026-12-06'
  })
  await assertPeriodLabels(comparison, '2026-12-07', '2026-12-13', '2026-11-30', '2026-12-06')

  await setCurrentRange(comparison, '2026-12-08', '2026-12-14')
  await assertDerivedRange(page, '2026-12-08', '2026-12-14')
  await assertRange(comparison, {
    currentStart: '2026-12-08',
    currentEnd: '2026-12-14',
    previousStart: '2026-12-01',
    previousEnd: '2026-12-07'
  })
  await page.screenshot({ path: resolve(artifactDirectory, 'comparison-100-to-120.png'), fullPage: true })

  await setCurrentRange(comparison, '2026-12-14', '2026-12-14')
  await assertRange(comparison, {
    currentStart: '2026-12-14',
    currentEnd: '2026-12-14',
    previousStart: '2026-12-13',
    previousEnd: '2026-12-13'
  })
  await assertPeriodLabels(comparison, '2026-12-14', '2026-12-14', '2026-12-13', '2026-12-13')
  await assertMetricNumber(comparison.getByTestId('comparison-current-value'), 60)
  await assertMetricNumber(comparison.getByTestId('comparison-previous-value'), 10)
  await assertMetricNumber(comparison.getByTestId('comparison-difference'), 50)
  await expect(comparison.getByTestId('comparison-change')).toContainText(/\+500(?:\.0+)?%/)
  await assertDerivedRange(page, '2026-12-14', '2026-12-14')

  const goalPanel = dialog.getByTestId('metric-goal-panel')
  await goalPanel.getByTestId('metric-goal-period').selectOption('month')
  await goalPanel.getByTestId('metric-goal-target').fill('50')
  await goalPanel.getByTestId('metric-goal-save').click()
  await expect(goalPanel.getByTestId('metric-goal-current')).toContainText('60')
  await expect(goalPanel.getByTestId('metric-goal-target-value')).toContainText('50')
  await expect(goalPanel.getByTestId('metric-goal-completion')).toContainText('120%')
  await expect(goalPanel.getByTestId('metric-goal-gap')).toContainText('已超出目标 10')
  await expect(goalPanel.getByTestId('metric-goal-status')).toHaveText('已达成目标')
  await expect(goalPanel.getByTestId('metric-goal-status')).toHaveAttribute('data-reached', 'true')

  await page.reload()
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const restoredDialog = page.getByTestId('metric-detail-dialog')
  const restoredGoalPanel = restoredDialog.getByTestId('metric-goal-panel')
  const restoredComparison = restoredDialog.getByTestId('metric-comparison-panel')
  await expect(restoredGoalPanel.getByTestId('metric-goal-target-value')).toContainText('50')
  await expect(restoredGoalPanel.getByTestId('metric-goal-current')).toContainText('60')
  await expect(restoredGoalPanel.getByTestId('metric-goal-status')).toHaveText('已达成目标')
  await assertRange(restoredComparison, {
    currentStart: '2026-12-14',
    currentEnd: '2026-12-14',
    previousStart: '2026-12-13',
    previousEnd: '2026-12-13'
  })

  await replaceMetricFixture(page, fixture, 'zeroBaseline')
  await page.reload()
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const zeroDialog = page.getByTestId('metric-detail-dialog')
  const zeroComparison = zeroDialog.getByTestId('metric-comparison-panel')
  await setCurrentRange(zeroComparison, '2026-12-08', '2026-12-14')
  await assertMetricNumber(zeroComparison.getByTestId('comparison-current-value'), 70)
  await assertMetricNumber(zeroComparison.getByTestId('comparison-previous-value'), 0)
  await assertMetricNumber(zeroComparison.getByTestId('comparison-difference'), 70)
  await expect(zeroComparison).toContainText('上期数值为 0，无法计算变化比例。')
  await expect(zeroComparison.getByTestId('comparison-previous-coverage-values')).toHaveText('有效值 7 条 · 缺失值 0 条')
  await page.screenshot({ path: resolve(artifactDirectory, 'comparison-zero-baseline.png'), fullPage: true })

  await replaceMetricFixture(page, fixture, 'missingPrevious')
  await page.reload()
  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const missingComparison = page.getByTestId('metric-detail-dialog').getByTestId('metric-comparison-panel')
  await setCurrentRange(missingComparison, '2026-12-08', '2026-12-14')
  await assertMetricNumber(missingComparison.getByTestId('comparison-current-value'), 70)
  await expect(missingComparison.getByTestId('comparison-previous-value')).toHaveText('暂无数据')
  await expect(missingComparison).toContainText('上期暂无数据，无法计算变化比例。')
  await expect(missingComparison.getByTestId('comparison-previous-coverage-days')).toHaveText('已记录 7 / 7 天')
  await expect(missingComparison.getByTestId('comparison-previous-coverage-values')).toHaveText('有效值 0 条 · 缺失值 7 条')
  await page.screenshot({ path: resolve(artifactDirectory, 'comparison-missing-previous.png'), fullPage: true })

  assert.deepEqual(browserErrors, { console: [], page: [], http5xx: [] }, `浏览器错误日志：${JSON.stringify(browserErrors, null, 2)}`)
  await writeJson(browserLogPath, browserErrors)
  await writeJson(resultPath, {
    status: 'passed',
    baseUrl,
    serverStartedBySmoke: Boolean(server),
    fixturePath,
    screenshots: [
      resolve(artifactDirectory, 'comparison-100-to-120.png'),
      resolve(artifactDirectory, 'comparison-zero-baseline.png'),
      resolve(artifactDirectory, 'comparison-missing-previous.png')
    ],
    checks: [
      '100→120，差值 +20，变化比例 +20%',
      '独立选择不同长度、非相邻上期并计算 100→120，差值 +100，变化比例 +500%',
      '独立上期日期刷新后恢复，并可恢复相邻周期',
      '相邻等长上期、日期文字与边界计算',
      '比较日期与趋势日期范围双向联动',
      '缩短为单日并重新计算',
      '目标设置、已达成状态和重载恢复',
      '两期覆盖统计、上期缺失值记录及上期为零/无有效值提示',
      '浏览器 console.error、pageerror 与 HTTP 5xx'
    ],
    browserErrors
  })
  console.log(`周期对比烟测通过。临时工件：${artifactDirectory}`)
} catch (error) {
  testFailure = error
  if (page && !page.isClosed()) {
    try {
      await page.screenshot({ path: resolve(artifactDirectory, 'failure.png'), fullPage: true })
    } catch {
      // 页面可能已在启动错误后关闭。
    }
  }
  await writeJson(browserLogPath, browserErrors)
  await writeJson(resultPath, {
    status: 'failed',
    baseUrl,
    serverStartedBySmoke: Boolean(server),
    error: error instanceof Error ? error.stack ?? error.message : String(error),
    browserErrors
  })
  throw error
} finally {
  await context?.close()
  await browser?.close()
  await stopServer(server)
  const logClosed = once(viteLogStream, 'close')
  viteLogStream.end()
  await logClosed
  assert.ok(!server || server.exitCode !== null || server.signalCode !== null, '烟测启动的 Vite 子进程没有退出')
  if (testFailure) console.error(`烟测工件保留在 ${artifactDirectory}`)
}

async function replaceMetricFixture(page, fixture, caseName) {
  const sample = fixture.cases[caseName]
  assert.ok(sample, `缺少烟测 fixture 场景：${caseName}`)
  await page.evaluate(({ fixture, sample }) => {
    const dataset = JSON.parse(localStorage.getItem(fixture.dashboardStorageKey) ?? 'null')
    const metric = dataset?.kpis?.find(item => item.id === 'metric-revenue')
    if (!metric) throw new Error('收入场景快照中缺少 metric-revenue')

    metric.aggregation = 'sum'
    metric.cumulative = false
    metric.observations = [
      ...sample.previousValues.map((value, index) => ({ date: `2026-12-${String(index + 1).padStart(2, '0')}`, value })),
      ...sample.currentValues.map((value, index) => ({ date: `2026-12-${String(index + 8).padStart(2, '0')}`, value }))
    ]
    localStorage.setItem(fixture.dashboardStorageKey, JSON.stringify(dataset))
    localStorage.setItem(fixture.derivedMetricStorageKey, JSON.stringify(fixture.derivedMetricDefinitions))
    localStorage.removeItem(fixture.derivedDateRangeStorageKey)
  }, { fixture, sample })
}

async function setCurrentRange(comparison, startDate, endDate) {
  await comparison.getByTestId('comparison-current-start').fill(startDate)
  await comparison.getByTestId('comparison-current-end').fill(endDate)
}

async function setPreviousRange(comparison, startDate, endDate) {
  await comparison.getByTestId('comparison-previous-start').fill(startDate)
  await comparison.getByTestId('comparison-previous-end').fill(endDate)
}

async function assertRange(comparison, { currentStart, currentEnd, previousStart, previousEnd }) {
  await expect(comparison.getByTestId('comparison-current-start')).toHaveValue(currentStart)
  await expect(comparison.getByTestId('comparison-current-end')).toHaveValue(currentEnd)
  await expect(comparison.getByTestId('comparison-previous-start')).toHaveValue(previousStart)
  await expect(comparison.getByTestId('comparison-previous-end')).toHaveValue(previousEnd)
}

async function assertPeriodLabels(comparison, currentStart, currentEnd, previousStart, previousEnd) {
  await expect(comparison.getByTestId('comparison-current-period')).toContainText(currentStart)
  await expect(comparison.getByTestId('comparison-current-period')).toContainText(currentEnd)
  await expect(comparison.getByTestId('comparison-previous-period')).toContainText(previousStart)
  await expect(comparison.getByTestId('comparison-previous-period')).toContainText(previousEnd)
}

async function assertDerivedRange(page, startDate, endDate) {
  await expect(page.getByTestId('derived-date-start')).toHaveValue(startDate)
  await expect(page.getByTestId('derived-date-end')).toHaveValue(endDate)
}

async function assertMetricNumber(locator, expected) {
  await expect.poll(async () => {
    const text = await locator.innerText()
    const actual = Number(text.replaceAll(',', '').match(/[+-]?\d+(?:\.\d+)?/)?.[0])
    return Number.isFinite(actual) ? actual : null
  }).toBe(expected)
}

async function writeJson(path, value) {
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`)
}

async function existingServer(url) {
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
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`Vite 提前退出，代码 ${child.exitCode}。`)
    }
    if (await existingServer(url)) return
    await delay(250)
  }
  throw new Error(`MetricDeck 未能在 30 秒内启动：${url}`)
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  const gracefulExit = await Promise.race([exited.then(() => true), delay(2_000).then(() => false)])
  if (gracefulExit || child.exitCode !== null) return
  const forcedExit = once(child, 'exit')
  child.kill('SIGKILL')
  await forcedExit
}
