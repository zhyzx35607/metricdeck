import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access, mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = process.cwd()
const tempRoot = resolve(tmpdir())
const requestedArtifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
const artifactDirectory = requestedArtifactDirectory
  ? resolve(isAbsolute(requestedArtifactDirectory) ? requestedArtifactDirectory : tempRoot, requestedArtifactDirectory)
  : await mkdtemp(resolve(tempRoot, 'metricdeck-dashboard-period-compare-'))
const relativeArtifactPath = relative(tempRoot, artifactDirectory)
assert.ok(
  relativeArtifactPath === '' || (!relativeArtifactPath.startsWith(`..${sep}`) && relativeArtifactPath !== '..' && !isAbsolute(relativeArtifactPath)),
  `烟测证据目录必须位于 TMPDIR (${tempRoot}) 内：${artifactDirectory}`
)
const screenshots = {
  values: resolve(artifactDirectory, 'dashboard-period-comparison-values.png'),
  zeroBaseline: resolve(artifactDirectory, 'dashboard-period-comparison-zero-baseline.png'),
  noData: resolve(artifactDirectory, 'dashboard-period-comparison-no-data.png'),
  zeroVersusMissing: resolve(artifactDirectory, 'dashboard-period-comparison-zero-versus-missing.png'),
  dashboardFilter: resolve(artifactDirectory, 'dashboard-single-period-filter.png')
}
const runtimeErrors = []
const browserLogEntries = []
const previewOutput = []
let browser
let context
let server
let failure
let browserExecutablePath = ''
let browserVersion = ''

await mkdir(artifactDirectory, { recursive: true })

try {
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  recordBrowserLog('preview.start', { url: baseUrl, port })
  server = startPreview(port)
  await waitForServer(baseUrl, server)

  browser = await launchBrowser()
  recordBrowserLog('browser.ready', {
    engine: 'chromium',
    executablePath: browserExecutablePath,
    version: browserVersion,
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    headless: true
  })
  context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1600, height: 1000 } })
  monitorContext(context)
  const page = await context.newPage()
  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  recordBrowserLog('page.goto.start', { url: baseUrl })
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  recordBrowserLog('page.goto.complete', { url: page.url() })
  await page.getByTestId('scenario-revenue-example').click()
  await waitForStoredDashboard(page, 'revenue-example')
  const comparisonToggle = page.getByTestId('dashboard-period-comparison-toggle')
  await expect(comparisonToggle).toBeVisible()
  await comparisonToggle.click()

  const comparison = page.getByTestId('dashboard-period-comparison')
  const currentStart = comparison.getByTestId('dashboard-period-current-start')
  const currentEnd = comparison.getByTestId('dashboard-period-current-end')
  const previousStart = comparison.getByTestId('dashboard-period-previous-start')
  const previousEnd = comparison.getByTestId('dashboard-period-previous-end')
  const revenueRow = comparison.getByTestId('dashboard-period-comparison-metric-metric-revenue')
  const exportButton = comparison.getByTestId('dashboard-period-comparison-export-csv')
  const dashboardStart = page.getByTestId('derived-date-start')
  const dashboardEnd = page.getByTestId('derived-date-end')

  await expect(revenueRow).toContainText('求和 · $')
  await expect(revenueRow).toContainText('累计指标')
  await currentStart.fill('2026-11-01')
  await currentEnd.fill('2026-11-30')
  await expect(currentStart).toHaveValue('2026-11-01')
  await expect(currentEnd).toHaveValue('2026-11-30')
  await expect(previousStart).toHaveValue('2026-10-01')
  await expect(previousEnd).toHaveValue('2026-10-31')
  await expect(dashboardStart).toHaveValue('2026-11-01')
  await expect(dashboardEnd).toHaveValue('2026-11-30')
  await expectComparison(revenueRow, {
    current: '360,000 $',
    previous: '280,000 $',
    difference: '+80,000 $',
    percent: '+28.57%'
  })
  await expect(exportButton).toBeEnabled()

  await downloadAndAssertComparisonCsv(page, exportButton, 'revenue-november.csv', {
    currentStart: '2026-11-01',
    currentEnd: '2026-11-30',
    previousStart: '2026-10-01',
    previousEnd: '2026-10-31',
    currentValue: 360000,
    previousValue: 280000,
    difference: 80000,
    percent: 28.57142857142857
  })

  await currentStart.fill('2026-12-01')
  await currentEnd.fill('2026-12-14')
  await expect(currentStart).toHaveValue('2026-12-01')
  await expect(currentEnd).toHaveValue('2026-12-14')
  await expect(previousStart).toHaveValue('2026-11-17')
  await expect(previousEnd).toHaveValue('2026-11-30')
  await expect(dashboardStart).toHaveValue('2026-12-01')
  await expect(dashboardEnd).toHaveValue('2026-12-14')
  await expectComparison(revenueRow, {
    current: '80,000 $',
    previous: '360,000 $',
    difference: '−280,000 $',
    percent: '−77.78%'
  })
  await downloadAndAssertComparisonCsv(page, exportButton, 'revenue-december.csv', {
    currentStart: '2026-12-01',
    currentEnd: '2026-12-14',
    previousStart: '2026-11-17',
    previousEnd: '2026-11-30',
    currentValue: 80000,
    previousValue: 360000,
    difference: -280000,
    percent: -77.77777777777779
  })
  await page.screenshot({ path: screenshots.values, fullPage: true })

  await currentStart.fill('2026-11-01')
  await currentEnd.fill('2026-11-30')
  await previousStart.fill('2026-10-01')
  await previousEnd.fill('2026-10-01')
  await expect(previousStart).toHaveValue('2026-10-01')
  await expect(previousEnd).toHaveValue('2026-10-01')
  await expectComparison(revenueRow, {
    current: '360,000 $',
    previous: '0 $',
    difference: '+360,000 $',
    percent: '—'
  })
  await expect(revenueRow.getByTestId('comparison-status')).toContainText('上期数值为 0')
  await downloadAndAssertComparisonCsv(page, exportButton, 'revenue-zero-baseline.csv', {
    currentStart: '2026-11-01',
    currentEnd: '2026-11-30',
    previousStart: '2026-10-01',
    previousEnd: '2026-10-01',
    currentValue: 360000,
    previousValue: 0,
    difference: 360000,
    percentUnavailable: '不适用（对照值为 0）'
  })
  await page.screenshot({ path: screenshots.zeroBaseline, fullPage: true })

  await currentStart.fill('2026-10-02')
  await currentEnd.fill('2026-10-02')
  await expect(previousStart).toHaveValue('2026-10-01')
  await expect(previousEnd).toHaveValue('2026-10-01')
  await expectComparison(revenueRow, {
    current: '暂无数据',
    previous: '0 $',
    difference: '—',
    percent: '—'
  })
  await expect(revenueRow.getByTestId('comparison-status')).toContainText('本期暂无数据')
  await downloadAndAssertComparisonCsv(page, exportButton, 'revenue-missing-versus-zero.csv', {
    currentStart: '2026-10-02',
    currentEnd: '2026-10-02',
    previousStart: '2026-10-01',
    previousEnd: '2026-10-01',
    currentUnavailable: true,
    previousValue: 0,
    differenceUnavailable: true,
    percentUnavailable: '不可比较'
  })
  await page.screenshot({ path: screenshots.zeroVersusMissing, fullPage: true })

  await currentStart.fill('2026-12-15')
  await currentEnd.fill('2026-12-16')
  await expect(currentStart).toHaveValue('2026-12-15')
  await expect(currentEnd).toHaveValue('2026-12-16')
  await expect(dashboardStart).toHaveValue('2026-12-15')
  await expect(dashboardEnd).toHaveValue('2026-12-16')
  await expectComparison(revenueRow, {
    current: '暂无数据',
    previous: '80,000 $',
    difference: '—',
    percent: '—'
  })
  await expect(revenueRow.getByTestId('comparison-status')).toContainText('本期暂无数据')
  await expect(exportButton).toBeEnabled()
  await downloadAndAssertComparisonCsv(page, exportButton, 'revenue-empty-current.csv', {
    currentStart: '2026-12-15',
    currentEnd: '2026-12-16',
    previousStart: '2026-12-13',
    previousEnd: '2026-12-14',
    currentUnavailable: true,
    previousValue: 80000,
    differenceUnavailable: true,
    percentUnavailable: '不可比较'
  })
  await page.screenshot({ path: screenshots.noData, fullPage: true })

  await comparisonToggle.click()
  await expect(comparison).not.toBeVisible()
  await expect(dashboardStart).toHaveValue('2026-12-15')
  await expect(dashboardEnd).toHaveValue('2026-12-16')
  await dashboardStart.fill('2026-11-01')
  await dashboardEnd.fill('2026-11-30')
  await comparisonToggle.click()
  await expect(comparison).toBeVisible()
  await expect(currentStart).toHaveValue('2026-11-01')
  await expect(currentEnd).toHaveValue('2026-11-30')
  await expectComparison(revenueRow, {
    current: '360,000 $',
    previous: '280,000 $',
    difference: '+80,000 $',
    percent: '+28.57%'
  })
  await page.screenshot({ path: screenshots.dashboardFilter, fullPage: true })

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现错误：\n${runtimeErrors.join('\n')}`)
  await writeFile(resolve(artifactDirectory, 'manual-calculation.md'), [
    '# 指标看板周期比较人工核算',
    '',
    '样例由收入看板预设生成；浏览器固定时间为 2026-12-14。季度累计快照为 2026-10-01=0、2026-10-31=280000、2026-11-30=640000、2026-12-14=720000。指标标注为“求和 · 累计指标”，每期值按“期内最新快照 − 期前最新快照”计算，不将累计快照逐条相加。',
    '',
    '| 情形 | 本期 / 对照期 | 人工预期 | 页面实际 | CSV 实际 |',
    '| --- | --- | --- | --- | --- |',
    '| 周期聚合 | 2026-11-01..30 / 2026-10-01..31 | 本期 640000−280000=360000；对照 280000−0=280000；差额 +80000；变化率 80000÷280000×100=28.5714% | 360,000 $ / 280,000 $ / +80,000 $ / +28.57% | 360000 / 280000 / 80000 / 28.57142857142857 |',
    '| 周期聚合 | 2026-12-01..14 / 2026-11-17..30 | 本期 720000−640000=80000；对照 640000−280000=360000；差额 −280000；变化率 −280000÷360000×100=−77.7778% | 80,000 $ / 360,000 $ / −280,000 $ / −77.78% | 80000 / 360000 / -280000 / -77.77777777777779 |',
    '| 数值零基数 | 2026-11-01..30 / 2026-10-01 | 本期 360000；对照期有真实观测且值为 0；差额 +360000；零分母变化率不可定义 | 360,000 $ / 0 $ / +360,000 $ / —，状态“上期数值为 0” | 360000 / 0 / 360000 / 不适用（对照值为 0） |',
    '| 缺失与数值零 | 2026-10-02 / 2026-10-01 | 本期无观测；对照期有一条值为 0 的观测；差额、变化率不可比较 | 暂无数据 / 0 $ / — / —，状态“本期暂无数据” | 无数据 / 0 / 不可比较 / 不可比较 |',
    '| 本期无数据 | 2026-12-15..16 / 2026-12-13..14 | 本期无观测；对照期累计增量 720000−640000=80000；差额、变化率不可比较 | 暂无数据 / 80,000 $ / — / — | 无数据 / 80000 / 不可比较 / 不可比较 |',
    '',
    '2026-10-01 有一条值为 0 的观测，2026-10-02 没有观测。页面和 `revenue-missing-versus-zero.csv` 分别显示本期“暂无数据”/“无数据”与对照期 `0 $`/`0`，所以缺失值不会被误当成数值零。零基数是另一种情况：本期和对照期都有数据，绝对变化可计算，但变化率因分母为 0 而不可定义。',
    '',
    'CSV 文件均由真实 Chromium 页面下载事件保存，并逐项断言周期、金额、差额和变化率；页面文本与对应 CSV 数值/状态逐项一致。截图 `dashboard-period-comparison-values.png`、`dashboard-period-comparison-zero-baseline.png`、`dashboard-period-comparison-zero-versus-missing.png` 和 `dashboard-period-comparison-no-data.png` 分别记录周期聚合、数值零基数、无观测对照数值零、整个本期无数据。'
  ].join('\n') + '\n')
  console.log(`[烟测] 看板周期对比截图、CSV 和运行日志：${artifactDirectory}`)
  console.log('[烟测] 页面聚合口径、人工核算结果及 CSV 的周期、金额、差额和变化率一致。')
  console.log('[烟测] 修改周期后重新下载、零基准、零值与无观测区间、无数据范围和单周期筛选联动通过。')
} catch (error) {
  failure = error
  throw error
} finally {
  try {
    await context?.close()
  } finally {
    try {
      await browser?.close()
    } finally {
      try {
        await stopPreview(server)
      } finally {
        const log = [
          `Result: ${failure ? 'failed' : 'passed'}`,
          ...(failure ? [`Failure: ${failure.stack ?? failure}`] : []),
          'Browser metadata:',
          `Executable: ${browserExecutablePath || 'unavailable'}`,
          `Version: ${browserVersion || 'unavailable'}`,
          `Node: ${process.version}`,
          `Platform: ${process.platform} ${process.arch}`,
          'Browser events:',
          ...(browserLogEntries.length ? browserLogEntries : ['none']),
          'Browser/runtime errors:',
          ...(runtimeErrors.length ? runtimeErrors : ['none']),
          'Vite preview output:',
          ...(previewOutput.length ? previewOutput.join('').trimEnd().split('\n') : ['none'])
        ].join('\n')
        await writeFile(resolve(artifactDirectory, 'browser.log'), `${log}\n`)
        console.log(`[烟测] 日志：${resolve(artifactDirectory, 'browser.log')}`)
      }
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
  browserExecutablePath = executablePath
  try {
    await access(executablePath, constants.X_OK)
  } catch {
    throw new Error(`找不到可执行 Chromium：${executablePath}。设置 METRICDECK_CHROMIUM_PATH 指向已有浏览器，或设置 PLAYWRIGHT_BROWSERS_PATH 指向已有缓存。此烟测不会自动下载浏览器。`)
  }
  const launchedBrowser = await chromium.launch({ headless: true, executablePath })
  browserVersion = launchedBrowser.version()
  return launchedBrowser
}

function monitorContext(browserContext) {
  browserContext.on('page', page => {
    recordBrowserLog('page.created', { url: page.url() })
    page.on('framenavigated', frame => {
      recordBrowserLog('navigation', { mainFrame: frame === page.mainFrame(), url: frame.url() })
    })
    page.on('console', message => {
      const location = message.location()
      recordBrowserLog('console', {
        level: message.type(),
        url: page.url(),
        text: message.text(),
        location: location.url ? `${location.url}:${location.lineNumber}:${location.columnNumber}` : ''
      })
      if (message.type() === 'error') runtimeErrors.push(`console.error ${page.url()}: ${message.text()}`)
    })
    page.on('pageerror', error => {
      recordBrowserLog('pageerror', { url: page.url(), message: error.message, stack: error.stack ?? '' })
      runtimeErrors.push(`pageerror ${page.url()}: ${error.message}`)
    })
    page.on('response', response => {
      const status = response.status()
      recordBrowserLog('response', { status, method: response.request().method(), url: response.url() })
      if (status >= 500) runtimeErrors.push(`HTTP ${status} ${response.url()}`)
    })
    page.on('requestfailed', request => {
      const requestFailure = request.failure()
      const failureText = requestFailure?.errorText ?? 'unknown'
      recordBrowserLog('requestfailed', {
        method: request.method(),
        url: request.url(),
        errorText: failureText
      })
      runtimeErrors.push(`requestfailed ${request.method()} ${request.url()}: ${failureText}`)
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

async function downloadAndAssertComparisonCsv(page, button, artifactFilename, expected) {
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  assert.match(download.suggestedFilename(), /\.csv$/i, '看板周期对比必须下载 CSV 文件。')
  const path = resolve(artifactDirectory, artifactFilename)
  await download.saveAs(path)
  const fileStat = await stat(path)
  recordBrowserLog('download.saved', {
    suggestedFilename: download.suggestedFilename(),
    path,
    bytes: fileStat.size
  })
  const contents = (await readFile(path)).toString('utf8')
  assert.ok(contents.startsWith('\uFEFF'), 'CSV 应包含 UTF-8 BOM，便于表格软件识别中文。')
  const rows = parseCsv(contents.replace(/^\uFEFF/, ''))
  assert.deepEqual(rows[0], ['指标', '本期范围', '对照期范围', '本期值', '对照期值', '绝对变化', '变化百分比'])
  const revenue = rows.find(row => row[0] === '季度收入')
  assert.ok(revenue, '导出的对比 CSV 应包含季度收入指标。')
  assert.ok(revenue[1].includes(expected.currentStart) && revenue[1].includes(expected.currentEnd), `CSV 本期范围不匹配：${revenue[1]}`)
  assert.ok(revenue[2].includes(expected.previousStart) && revenue[2].includes(expected.previousEnd), `CSV 对照期范围不匹配：${revenue[2]}`)

  if (expected.currentUnavailable) {
    assert.equal(revenue[3], '无数据')
  } else {
    assertCsvNumber(revenue[3], expected.currentValue, '本期值')
  }
  if (expected.previousValue === undefined) {
    assert.equal(revenue[4], '无数据')
  } else {
    assertCsvNumber(revenue[4], expected.previousValue, '对照期值')
  }
  if (expected.differenceUnavailable) {
    assert.equal(revenue[5], '不可比较')
  } else {
    assertCsvNumber(revenue[5], expected.difference, '绝对变化')
  }
  if (expected.percentUnavailable) {
    assert.equal(revenue[6], expected.percentUnavailable)
  } else {
    assert.ok(Number.isFinite(Number(revenue[6])), `CSV 变化百分比不是数值：${revenue[6]}`)
    assert.ok(Math.abs(Number(revenue[6]) - expected.percent) < 0.01, `CSV 变化百分比不匹配：${revenue[6]}`)
  }
}

function recordBrowserLog(event, details = {}) {
  const detailText = Object.entries(details)
    .map(([key, value]) => `${key}=${JSON.stringify(value)}`)
    .join(' ')
  browserLogEntries.push(`${new Date().toISOString()} ${event}${detailText ? ` ${detailText}` : ''}`)
}

function parseCsv(text) {
  return text.split(/\r?\n/).filter(line => line.length > 0).map(parseCsvRow)
}

function parseCsvRow(line) {
  const fields = []
  let field = ''
  let insideQuotes = false

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index]
    if (character === '"') {
      if (insideQuotes && line[index + 1] === '"') {
        field += '"'
        index += 1
      } else {
        insideQuotes = !insideQuotes
      }
    } else if (character === ',' && !insideQuotes) {
      fields.push(field)
      field = ''
    } else {
      field += character
    }
  }

  assert.equal(insideQuotes, false, 'CSV 包含未闭合的引号。')
  fields.push(field)
  return fields
}

function assertCsvNumber(value, expected, label) {
  assert.ok(Number.isFinite(Number(value)), `CSV ${label}不是数值：${value}`)
  assert.ok(Math.abs(Number(value) - expected) < 0.01, `CSV ${label}不匹配：${value}`)
}
