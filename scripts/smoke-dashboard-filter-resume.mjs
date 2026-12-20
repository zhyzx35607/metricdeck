import assert from 'node:assert/strict'
import { constants } from 'node:fs'
import { access, mkdir, readFile, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect } from '@playwright/test'

const workspace = process.cwd()
const fixturePath = resolve(workspace, 'public/examples/change-drivers-sales.csv')
const artifactRoot = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  ? resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR)
  : null
const runtimeErrors = []
const previewOutput = []
const contexts = []
const artifacts = { screenshots: [], downloads: [], records: [] }
const sessionRecord = {
  recordType: 'automated-browser-session-resume-replay',
  interactionSource: 'Playwright Chromium UI interactions; not a human-authored observation',
  startedAt: new Date().toISOString(),
  events: []
}
let artifactDirectory = artifactRoot
let browser
let page
let server
let failure
let expectedRecordCounts = null

try {
  if (!artifactDirectory) artifactDirectory = await (await import('node:fs/promises')).mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'metricdeck-dashboard-filter-resume-'))
  await mkdir(artifactDirectory, { recursive: true })

  const fixtureCsv = await readFile(fixturePath, 'utf8')
  const fixture = parseCsv(fixtureCsv)
  const expected = deriveExpectations(fixture)
  expectedRecordCounts = {
    independentlyCalculatedFrom: 'public/examples/change-drivers-sales.csv',
    filteredSevenDaysOnline: { rows: expected.filtered.rows.length, salesTotal: expected.filtered.total },
    clearedThirtyDaysAllChannels: { rows: expected.cleared.rows.length, salesTotal: expected.cleared.total }
  }
  const distIndex = resolve(workspace, 'dist/index.html')
  try {
    await access(distIndex)
  } catch {
    await buildApplication()
  }

  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = startPreview(port)
  await waitForServer(baseUrl, server)

  browser = await launchBrowser()
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1920, height: 1080 } })
  contexts.push(context)
  monitorContext(context)
  page = await context.newPage()
  await page.clock.install({ time: new Date('2026-03-14T12:00:00Z') })
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  await expect(page.getByTestId('csv-scorecards-open')).toBeVisible()
  await page.screenshot({ path: artifactPath('dashboard-initial.png'), fullPage: true })
  artifacts.screenshots.push('dashboard-initial.png')

  await page.getByTestId('csv-scorecards-open').click()
  await expect(page.getByTestId('csv-dashboard')).toBeVisible()
  await page.getByTestId('csv-file-input').setInputFiles(fixturePath)
  await page.getByTestId('csv-date-column').selectOption(expected.dateColumn)
  await page.getByTestId(`csv-measure-${expected.measureColumn}`).check()
  await page.getByTestId('csv-aggregation').selectOption('sum')
  await page.getByTestId('csv-period').selectOption('7')
  await page.getByTestId('monthly-target-dimension').selectOption(expected.dimensionColumn)
  await page.getByTestId('monthly-target-region').selectOption(expected.dimensionValue)

  await expectFilteredState(page, expected.filtered)
  recordSessionEvent('筛选完成，准备离开分析页', page, '#csv-scorecards', expected.filtered)
  await page.screenshot({ path: artifactPath('filtered-seven-days-online.png'), fullPage: true })
  artifacts.screenshots.push('filtered-seven-days-online.png')
  await exportAndAssert(page, expected.filtered, 'filtered-details-initial.csv')

  await page.goBack()
  await expect(page.getByTestId('csv-dashboard')).toHaveCount(0)
  await expect(page.getByTestId('csv-scorecards-open')).toBeVisible()
  recordSessionEvent('浏览器后退，中断 CSV 分析页会话', page, '', null)
  await page.screenshot({ path: artifactPath('history-back-dashboard.png'), fullPage: true })
  artifacts.screenshots.push('history-back-dashboard.png')

  await page.goForward()
  await expect(page.getByTestId('csv-dashboard')).toBeVisible()
  await expectFilteredState(page, expected.filtered)
  recordSessionEvent('浏览器前进，恢复筛选会话', page, '#csv-scorecards', expected.filtered)
  await page.screenshot({ path: artifactPath('history-forward-restored-filters.png'), fullPage: true })
  artifacts.screenshots.push('history-forward-restored-filters.png')
  await exportAndAssert(page, expected.filtered, 'filtered-details-after-history-resume.csv')

  await page.reload({ waitUntil: 'domcontentloaded' })
  await expect(page.getByTestId('csv-dashboard')).toBeVisible()
  await expectFilteredState(page, expected.filtered)
  recordSessionEvent('刷新页面，恢复筛选会话', page, '#csv-scorecards', expected.filtered)
  await page.screenshot({ path: artifactPath('refresh-restored-filters.png'), fullPage: true })
  artifacts.screenshots.push('refresh-restored-filters.png')
  await exportAndAssert(page, expected.filtered, 'filtered-details-after-refresh.csv')

  await page.getByTestId('csv-clear-filters').click()
  await expectClearedState(page, expected.cleared)
  recordSessionEvent('清除筛选并核对控件、汇总与明细', page, '#csv-scorecards', expected.cleared)
  await page.screenshot({ path: artifactPath('cleared-filters.png'), fullPage: true })
  artifacts.screenshots.push('cleared-filters.png')
  await exportAndAssert(page, expected.cleared, 'filtered-details-after-clear.csv')

  await page.getByRole('button', { name: /返回经营看板/ }).click()
  await expect(page.getByTestId('csv-dashboard')).toHaveCount(0)
  await expect(page.getByTestId('csv-scorecards-open')).toBeVisible()
  recordSessionEvent('点击返回经营看板，结束 CSV 分析会话', page, '', null)
  await page.screenshot({ path: artifactPath('dashboard-after-return.png'), fullPage: true })
  artifacts.screenshots.push('dashboard-after-return.png')

  assert.deepEqual(runtimeErrors, [], `浏览器运行期间出现 console.error、pageerror 或 HTTP 5xx：\n${runtimeErrors.join('\n')}`)
  console.log('[smoke] Dashboard filter resume checks passed.')
  console.log(`[smoke] artifacts: ${artifactDirectory}`)
} catch (error) {
  failure = error
  console.error(`[smoke] Dashboard filter resume failed: ${error instanceof Error ? error.stack : String(error)}`)
  if (page && !page.isClosed() && artifactDirectory) {
    const screenshotName = 'failure-state.png'
    try {
      await page.screenshot({ path: artifactPath(screenshotName), fullPage: true })
      artifacts.screenshots.push(screenshotName)
    } catch (screenshotError) {
      artifacts.failureScreenshotError = screenshotError instanceof Error ? screenshotError.message : String(screenshotError)
    }
  }
  process.exitCode = 1
} finally {
  await Promise.allSettled(contexts.map(context => context.close()))
  await browser?.close().catch(() => {})
  await stopPreview(server)

  if (artifactDirectory) {
    try {
      await writeFile(artifactPath('session-resume-record.json'), `${JSON.stringify({
        ...sessionRecord,
        status: failure ? 'failed' : 'passed',
        expectedRecordCounts
      }, null, 2)}\n`, 'utf8')
      artifacts.records.push('session-resume-record.json')
    } catch (writeError) {
      console.error(`[smoke] Unable to write session-resume-record.json: ${writeError instanceof Error ? writeError.message : String(writeError)}`)
      process.exitCode = 1
    }

    const result = {
      status: failure ? 'failed' : 'passed',
      fixture: 'public/examples/change-drivers-sales.csv',
      expectedRecordCounts,
      artifactDirectory,
      artifacts,
      runtimeErrors,
      failure: failure ? { message: failure instanceof Error ? failure.message : String(failure), stack: failure instanceof Error ? failure.stack : undefined } : null,
      previewOutput: previewOutput.join('').slice(-4_000)
    }
    try {
      await writeFile(artifactPath('result.json'), `${JSON.stringify(result, null, 2)}\n`, 'utf8')
    } catch (writeError) {
      console.error(`[smoke] Unable to write result.json: ${writeError instanceof Error ? writeError.message : String(writeError)}`)
      process.exitCode = 1
    }
  }
}

function artifactPath(filename) {
  return join(artifactDirectory, filename)
}

function recordSessionEvent(action, targetPage, expectedHash, expectedState) {
  const url = new URL(targetPage.url())
  assert.equal(url.pathname, '/', '看板续看地址应保持应用根路径。')
  assert.equal(url.search, '', '看板续看地址不得包含 CSV 内容或筛选数据查询参数。')
  assert.equal(url.hash, expectedHash, '看板续看地址只能包含预期的页面路由片段。')
  assert.equal(url.href, `${url.origin}/${expectedHash}`, '看板续看地址不得包含原始 CSV 数据。')
  sessionRecord.events.push({
    observedAt: new Date().toISOString(),
    action,
    route: `${url.pathname}${url.hash}`,
    expectedRows: expectedState?.rows.length ?? null,
    expectedSalesTotal: expectedState?.total ?? null
  })
}

function parseCsv(source) {
  const text = source.replace(/^\uFEFF/, '')
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index]
    if (inQuotes) {
      if (character === '"' && text[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (character === '"') {
        inQuotes = false
      } else {
        field += character
      }
    } else if (character === '"') {
      assert.equal(field, '', `CSV 引号位置无效（偏移 ${index}）。`)
      inQuotes = true
    } else if (character === ',') {
      row.push(field)
      field = ''
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += character
    }
  }
  assert.equal(inQuotes, false, 'CSV 末尾存在未闭合的引号。')
  if (field.length || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter(parsedRow => parsedRow.some(value => value !== ''))
}

function deriveExpectations(csvRows) {
  assert.ok(csvRows.length >= 2, 'fixture 应至少有表头和一条记录。')
  const [headers, ...values] = csvRows
  const dateColumn = '日期'
  const measureColumn = '销售额'
  const dimensionColumn = '渠道'
  const dateIndex = headers.indexOf(dateColumn)
  const measureIndex = headers.indexOf(measureColumn)
  const dimensionIndex = headers.indexOf(dimensionColumn)
  assert.ok(dateIndex >= 0 && measureIndex >= 0 && dimensionIndex >= 0, 'fixture 缺少筛选烟测所需字段。')
  const records = values.map(row => {
    assert.equal(row.length, headers.length, 'fixture 中每条记录都应匹配表头列数。')
    return Object.fromEntries(headers.map((header, index) => [header, row[index]]))
  })
  const latestDate = records.map(row => row[dateColumn]).sort().at(-1)
  assert.ok(latestDate, 'fixture 必须包含有效日期。')
  const filtered = selectExpectedRows(records, { dateColumn, dimensionColumn, dimensionValue: '线上商城', latestDate, period: 7 })
  const cleared = selectExpectedRows(records, { dateColumn, dimensionColumn: '', dimensionValue: '', latestDate, period: 30 })
  assert.equal(filtered.rows.length, 7, 'fixture 的最近 7 天线上商城筛选应独立计算为 7 行。')
  assert.equal(filtered.total, 420, 'fixture 的最近 7 天线上商城销售额应独立计算为 420。')
  assert.equal(cleared.rows.length, 42, 'fixture 的最近 30 天全部渠道应独立计算为 42 行。')
  assert.equal(cleared.total, 1260, 'fixture 的最近 30 天全部渠道销售额应独立计算为 1260。')
  return {
    dateColumn,
    measureColumn,
    dimensionColumn,
    dimensionValue: '线上商城',
    filtered,
    cleared
  }
}

function selectExpectedRows(records, { dateColumn, dimensionColumn, dimensionValue, latestDate, period }) {
  const end = new Date(`${latestDate}T00:00:00Z`)
  end.setUTCDate(end.getUTCDate() - period + 1)
  const dateFrom = end.toISOString().slice(0, 10)
  const amountColumn = '销售额'
  const rows = records.filter(record => record[dateColumn] >= dateFrom
    && record[dateColumn] <= latestDate
    && (!dimensionColumn || record[dimensionColumn] === dimensionValue))
  return {
    rows,
    total: rows.reduce((sum, record) => sum + Number(record[amountColumn]), 0),
    period,
    dateFrom,
    dateTo: latestDate,
    dimensionColumn,
    dimensionValue
  }
}

async function expectFilteredState(targetPage, scenario) {
  await expect(targetPage.getByTestId('csv-date-column')).toHaveValue('日期')
  await expect(targetPage.getByTestId('csv-measure-销售额')).toBeChecked()
  await expect(targetPage.getByTestId('csv-aggregation')).toHaveValue('sum')
  await expect(targetPage.getByTestId('csv-period')).toHaveValue(String(scenario.period))
  await expect(targetPage.getByTestId('monthly-target-dimension')).toHaveValue(scenario.dimensionColumn)
  await expect(targetPage.getByTestId('monthly-target-region')).toHaveValue(scenario.dimensionValue)
  await expect(targetPage.getByTestId('csv-kpi-销售额').locator('.metric-value')).toHaveText(formatMetricValue(scenario.total))
  await expect(targetPage.getByTestId('csv-filtered-details-empty')).toHaveCount(0)
  await expect(targetPage.locator('[aria-labelledby="preview-title"] .section-heading span')).toHaveText(`共 ${scenario.rows.length} 行 · 显示 ${Math.min(scenario.rows.length, 6)} 行 · 3 列`)
  await expect(targetPage.locator('[aria-labelledby="preview-title"] tbody tr')).toHaveCount(Math.min(scenario.rows.length, 6))
}

async function expectClearedState(targetPage, scenario) {
  await expect(targetPage.getByTestId('csv-period')).toHaveValue(String(scenario.period))
  await expect(targetPage.getByTestId('monthly-target-dimension')).toHaveValue('')
  await expect(targetPage.getByTestId('monthly-target-region')).toHaveCount(0)
  await expect(targetPage.getByTestId('csv-kpi-销售额').locator('.metric-value')).toHaveText(formatMetricValue(scenario.total))
  await expect(targetPage.getByTestId('csv-filtered-details-empty')).toHaveCount(0)
  await expect(targetPage.locator('[aria-labelledby="preview-title"] .section-heading span')).toHaveText(`共 ${scenario.rows.length} 行 · 显示 ${Math.min(scenario.rows.length, 6)} 行 · 2 列`)
  await expect(targetPage.locator('[aria-labelledby="preview-title"] tbody tr')).toHaveCount(Math.min(scenario.rows.length, 6))
}

function formatMetricValue(value) {
  return new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 }).format(value)
}

async function exportAndAssert(targetPage, scenario, archiveName) {
  const button = targetPage.getByTestId('csv-export-filtered-details')
  await expect(button).toBeEnabled()
  const [download] = await Promise.all([targetPage.waitForEvent('download'), button.click()])
  assert.equal(download.suggestedFilename(), 'change-drivers-sales-filtered-details.csv', '明细导出文件名应稳定。')
  const downloadPath = await download.path()
  assert.ok(downloadPath, '浏览器下载文件应可读取。')
  const contents = await readFile(downloadPath, 'utf8')
  assert.ok(contents.startsWith('\uFEFF'), '导出 CSV 应含 UTF-8 BOM。')
  assert.ok(contents.includes('\r\n'), '导出 CSV 应使用 CRLF 记录分隔符。')
  const parsed = parseCsv(contents)
  const expectedHeaders = [
    '日期（日期）',
    '指标值（销售额）',
    ...(scenario.dimensionColumn ? [`业务维度（${scenario.dimensionColumn}）`] : [])
  ]
  const expectedRows = scenario.rows.map(record => [
    record.日期,
    record.销售额,
    ...(scenario.dimensionColumn ? [record[scenario.dimensionColumn]] : [])
  ])
  assert.deepEqual(parsed, [expectedHeaders, ...expectedRows], `${archiveName} 应与独立解析的 fixture 预期行完全一致。`)
  assert.equal(expectedRows.length, scenario.rows.length, 'CSV 明细行数应匹配独立 fixture 筛选结果。')
  await writeFile(artifactPath(archiveName), contents, 'utf8')
  artifacts.downloads.push(archiveName)
  await expect(targetPage.getByTestId('csv-export-filtered-details-status')).toHaveText(`已下载 ${scenario.rows.length} 行筛选明细（${scenario.dateFrom} 至 ${scenario.dateTo}）。`)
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
  const child = spawn(process.execPath, [
    resolve(workspace, 'node_modules/vite/bin/vite.js'),
    'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'
  ], { cwd: workspace, stdio: ['ignore', 'pipe', 'pipe'] })
  child.on('error', error => { child.spawnError = error })
  child.on('exit', (code, signal) => { child.exitStatus = { code, signal } })
  child.stdout.on('data', chunk => previewOutput.push(chunk.toString()))
  child.stderr.on('data', chunk => previewOutput.push(chunk.toString()))
  return child
}

async function stopPreview(child) {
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
    if (child.spawnError) throw new Error(`无法启动 Vite preview：${child.spawnError.message}`)
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Vite preview 提前退出：${previewOutput.join('').slice(-2_000)}`)
    }
    try {
      const response = await fetch(url)
      if (response.status >= 500) throw new Error(`Vite preview 返回 HTTP ${response.status}：${url}`)
      if (response.ok) return
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Vite preview 返回')) throw error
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
    throw new Error(`找不到可执行 Chromium：${executablePath}。设置 METRICDECK_CHROMIUM_PATH 指向已有浏览器，或运行 npx playwright install chromium。此烟测不会自动下载浏览器。`)
  }
  return chromium.launch({ headless: true, executablePath })
}

function monitorContext(context) {
  const monitorPage = monitoredPage => {
    monitoredPage.on('console', message => {
      if (message.type() === 'error') runtimeErrors.push(`console.error ${monitoredPage.url()}: ${message.text()}`)
    })
    monitoredPage.on('pageerror', error => runtimeErrors.push(`pageerror ${monitoredPage.url()}: ${error.message}`))
    monitoredPage.on('response', response => {
      if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()} ${response.url()}`)
    })
  }
  context.pages().forEach(monitorPage)
  context.on('page', monitorPage)
}

async function buildApplication() {
  const executable = process.platform === 'win32' ? 'npm.cmd' : 'npm'
  const child = spawn(executable, ['run', 'build'], { cwd: workspace, stdio: ['ignore', 'pipe', 'pipe'] })
  let output = ''
  child.stdout.on('data', chunk => { output += chunk.toString() })
  child.stderr.on('data', chunk => { output += chunk.toString() })
  const status = await new Promise((resolveBuild, rejectBuild) => {
    child.once('error', rejectBuild)
    child.once('exit', (code, signal) => resolveBuild({ code, signal }))
  })
  assert.equal(status.code, 0, `dist/index.html 不存在且 npm run build 失败：\n${output.slice(-4_000)}`)
}
