import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile, mkdtemp, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, errors, expect } from '@playwright/test'

const workspace = process.cwd()
const tempRoot = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  ? process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  : await mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'metricdeck-filtered-csv-smoke-'))
await mkdir(tempRoot, { recursive: true })
const runtimeErrors = []
const contexts = []
const dashboardStorageKey = 'metricdeck.business-event-dashboard.v1'
let browser
let server

try {
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = startVite(port)
  await waitForServer(baseUrl, server)
  browser = await launchBrowser()

  const sourceContext = await browser.newContext({ acceptDownloads: true, viewport: { width: 1920, height: 1080 } })
  contexts.push(sourceContext)
  await sourceContext.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseUrl })
  monitorContext(sourceContext)
  const sourcePage = await sourceContext.newPage()
  await sourcePage.clock.install({ time: new Date('2026-12-10T12:00:00Z') })
  await sourcePage.goto(baseUrl, { waitUntil: 'domcontentloaded' })
  await sourcePage.getByTestId('scenario-revenue-example').click()
  await waitForStoredDashboard(sourcePage, 'revenue-example')
  await expect(sourcePage.locator('.deck-main-title')).toHaveText('Northstar 收入与成本目标')

  const startDate = sourcePage.getByTestId('derived-date-start')
  const endDate = sourcePage.getByTestId('derived-date-end')
  const exportButton = sourcePage.getByTestId('dashboard-csv-export')
  const sortControl = sourcePage.getByTestId('dashboard-csv-sort')
  await startDate.fill('2026-10-01')
  await endDate.fill('2026-10-31')
  await expect(startDate).toHaveValue('2026-10-01')
  await expect(endDate).toHaveValue('2026-10-31')
  await expect(exportButton).toBeEnabled()

  const expectedAscendingRows = [
    ['2026-10-01', '季度订单', '0', '单'],
    ['2026-10-01', '季度访客', '0', '人'],
    ['2026-10-01', '季度收入', '0', '$'],
    ['2026-10-12', '平均订单金额', '86', '$ / 单'],
    ['2026-10-31', '季度订单', '3050', '单'],
    ['2026-10-31', '季度访客', '33333', '人'],
    ['2026-10-31', '季度收入', '280000', '$']
  ]
  const ascendingCsv = await downloadCsv(sourcePage, exportButton, 'dashboard-filtered-ascending.csv')
  assert.equal(ascendingCsv.download.suggestedFilename(), 'metricdeck-Northstar-收入与成本目标-2026-10-01_2026-10-31.csv')
  const ascendingRows = readDashboardCsv(ascendingCsv.contents)
  assert.equal(ascendingRows.length, 7, '日期筛选后的升序 CSV 应恰好包含七条观测。')
  assert.deepEqual(ascendingRows, expectedAscendingRows, '升序 CSV 应只包含筛选范围内的观测。')
  await sourcePage.screenshot({ path: join(tempRoot, 'dashboard-filtered-date-range.png'), fullPage: true })
  await exportButton.screenshot({ path: join(tempRoot, 'filtered-csv-export-control.png') })

  await sortControl.selectOption('date-desc')
  const descendingCsv = await downloadCsv(sourcePage, exportButton, 'dashboard-filtered-descending.csv')
  const expectedDescendingRows = [
    ...expectedAscendingRows.filter(([date]) => date === '2026-10-31'),
    ...expectedAscendingRows.filter(([date]) => date === '2026-10-12'),
    ...expectedAscendingRows.filter(([date]) => date === '2026-10-01')
  ]
  const descendingRows = readDashboardCsv(descendingCsv.contents)
  assert.equal(descendingRows.length, 7, '降序 CSV 应保持七条筛选观测。')
  assert.deepEqual(descendingRows, expectedDescendingRows, '降序 CSV 应按日期倒序并保持同日指标顺序。')
  await sortControl.selectOption('date-asc')

  await sourcePage.getByTestId('dashboard-copy-view-link').click()
  await expect(sourcePage.getByTestId('dashboard-copy-view-status')).toHaveText('视图链接已复制。')
  const sharedUrl = await sourcePage.evaluate(() => navigator.clipboard.readText())
  const parsedSharedUrl = new URL(sharedUrl)
  assert.equal(parsedSharedUrl.searchParams.get('scenario'), 'revenue-example')
  assert.equal(parsedSharedUrl.searchParams.get('startDate'), '2026-10-01')
  assert.equal(parsedSharedUrl.searchParams.get('endDate'), '2026-10-31')

  const recipientContext = await browser.newContext({ acceptDownloads: true, viewport: { width: 1920, height: 1080 } })
  contexts.push(recipientContext)
  monitorContext(recipientContext)
  const recipientPage = await recipientContext.newPage()
  await recipientPage.clock.install({ time: new Date('2026-12-10T12:00:00Z') })
  await recipientPage.goto(sharedUrl, { waitUntil: 'domcontentloaded' })
  await expect(recipientPage.getByTestId('derived-date-start')).toHaveValue('2026-10-01')
  await expect(recipientPage.getByTestId('derived-date-end')).toHaveValue('2026-10-31')
  const recipientExportButton = recipientPage.getByTestId('dashboard-csv-export')
  await expect(recipientExportButton).toBeEnabled()
  const recipientCsv = await downloadCsv(recipientPage, recipientExportButton, 'dashboard-share-restored.csv')
  assert.equal(recipientCsv.download.suggestedFilename(), 'metricdeck-Northstar-收入与成本目标-2026-10-01_2026-10-31.csv')
  const recipientRows = readDashboardCsv(recipientCsv.contents)
  assert.equal(recipientRows.length, 7, '分享链接首次打开后的 CSV 应恰好包含七条筛选观测。')
  assert.deepEqual(recipientRows, expectedAscendingRows, '新上下文首次打开分享链接后应可直接导出筛选结果。')

  const savedDatasetJson = await sourcePage.evaluate(key => localStorage.getItem(key), dashboardStorageKey)
  assert.ok(savedDatasetJson, '收入样例应已保存到浏览器存储。')
  const specialDataset = JSON.parse(savedDatasetJson)
  const specialLabels = [
    '=SUM(1,2)，中文逗号, "引号"\n换行',
    '+formula, plus',
    '-formula，减号',
    '@formula, at'
  ]
  const specialUnits = [
    '@HYPERLINK("x"), USD，"单位"\r\n第二行',
    '+unit, 单位',
    '-unit，单位',
    '=unit, 单位'
  ]
  const specialExpectedRows = []
  specialDataset.kpis.forEach((metric, index) => {
    if (index < specialLabels.length) {
      metric.label = specialLabels[index]
      metric.unit = specialUnits[index]
      metric.observations = [{ date: '2026-10-31', value: 123 + index }]
      specialExpectedRows.push([
        '2026-10-31',
        `'${specialLabels[index]}`,
        String(123 + index),
        `'${specialUnits[index]}`
      ])
    } else {
      metric.observations = []
    }
  })

  const specialContext = await browser.newContext({ acceptDownloads: true, viewport: { width: 1920, height: 1080 } })
  contexts.push(specialContext)
  monitorContext(specialContext)
  await specialContext.addInitScript(({ origin, storageKey, dashboardJson }) => {
    if (location.origin === origin) localStorage.setItem(storageKey, dashboardJson)
  }, { origin: new URL(baseUrl).origin, storageKey: dashboardStorageKey, dashboardJson: JSON.stringify(specialDataset) })
  const specialPage = await specialContext.newPage()
  await specialPage.clock.install({ time: new Date('2026-12-10T12:00:00Z') })
  await specialPage.goto(baseUrl, { waitUntil: 'domcontentloaded' })
  await expect(specialPage.locator('.deck-main-title')).toHaveText('Northstar 收入与成本目标')
  await specialPage.getByTestId('derived-date-start').fill('2026-10-31')
  await specialPage.getByTestId('derived-date-end').fill('2026-10-31')
  const specialExportButton = specialPage.getByTestId('dashboard-csv-export')
  await expect(specialExportButton).toBeEnabled()
  const specialCsv = await downloadCsv(specialPage, specialExportButton, 'dashboard-special-text.csv')
  const parsedSpecialRows = readDashboardCsv(specialCsv.contents)
  assert.deepEqual(sortRows(parsedSpecialRows), sortRows(specialExpectedRows), 'CSV 应正确引用并转义特殊文本，同时为公式前缀添加安全前缀。')
  await specialPage.screenshot({ path: join(tempRoot, 'dashboard-special-text.png'), fullPage: true })
  for (const row of parsedSpecialRows) {
    assert.ok(row[1].startsWith("'"), `指标标签公式前缀未被中和：${JSON.stringify(row[1])}`)
    assert.ok(row[3].startsWith("'"), `单位公式前缀未被中和：${JSON.stringify(row[3])}`)
  }

  await startDate.fill('2026-12-11')
  await endDate.fill('2026-12-15')
  await expect(exportButton).toBeDisabled()
  const emptyStatus = sourcePage.getByTestId('dashboard-csv-export-empty')
  await expect(emptyStatus).toBeVisible()
  await expect(emptyStatus).toHaveAttribute('role', 'status')
  await expect(emptyStatus).toContainText('当前日期范围内没有可导出的有日期观测')
  await sourcePage.screenshot({ path: join(tempRoot, 'dashboard-zero-results.png'), fullPage: true })
  await emptyStatus.screenshot({ path: join(tempRoot, 'filtered-csv-empty-status.png') })
  await Promise.all([
    expect(sourcePage.waitForEvent('download', { timeout: 500 })).rejects.toThrow(errors.TimeoutError),
    exportButton.evaluate(button => button.click())
  ])

  assert.deepEqual(runtimeErrors, [], '浏览器运行过程中不应出现控制台、页面或 HTTP 错误。')
  console.log('[smoke] Filtered CSV export checks passed.')
  console.log(`[smoke] 脱敏截图已保存在 ${tempRoot}`)
} finally {
  try {
    await Promise.all(contexts.map(context => context.close()))
  } finally {
    try {
      await browser?.close()
    } finally {
      await stopVite(server)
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

async function waitForStoredDashboard(page, scenarioId) {
  await expect.poll(() => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('metricdeck.business-event-dashboard.v1') ?? 'null')
    return saved?.id ?? ''
  }), { timeout: 10_000 }).toBe(scenarioId)
}

async function launchBrowser() {
  const launchOptions = { headless: true }
  if (process.env.METRICDECK_CHROMIUM_PATH) launchOptions.executablePath = process.env.METRICDECK_CHROMIUM_PATH
  return chromium.launch(launchOptions)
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

async function downloadCsv(page, button, archiveName) {
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  const downloadPath = await download.path()
  assert.ok(downloadPath, '浏览器下载文件应可读取。')
  const contents = await readFile(downloadPath, 'utf8')
  await writeFile(join(tempRoot, archiveName), contents, 'utf8')
  return { download, contents }
}

function readDashboardCsv(csv) {
  assert.ok(csv.startsWith('\uFEFF日期,指标,指标值,单位\r\n'), 'CSV 应包含 UTF-8 BOM、表头和 CRLF 记录分隔符。')
  const source = csv.slice(1)
  const rows = []
  let row = []
  let field = ''
  let insideQuotes = false
  let afterQuote = false

  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (insideQuotes) {
      if (character === '"' && source[index + 1] === '"') {
        field += '"'
        index += 1
      } else if (character === '"') {
        insideQuotes = false
        afterQuote = true
      } else {
        field += character
      }
      continue
    }

    if (afterQuote) {
      if (character === ',') {
        row.push(field)
        field = ''
        afterQuote = false
      } else if (character === '\r' && source[index + 1] === '\n') {
        row.push(field)
        rows.push(row)
        row = []
        field = ''
        afterQuote = false
        index += 1
      } else {
        throw new Error(`CSV 引号字段后存在非法字符，偏移 ${index}。`)
      }
      continue
    }

    if (character === '"') {
      assert.equal(field, '', `CSV 字段的引号位置无效，偏移 ${index}。`)
      insideQuotes = true
    } else if (character === ',') {
      row.push(field)
      field = ''
    } else if (character === '\r') {
      assert.equal(source[index + 1], '\n', `CSV 记录分隔符应为 CRLF，偏移 ${index}。`)
      row.push(field)
      rows.push(row)
      row = []
      field = ''
      index += 1
    } else if (character === '\n') {
      throw new Error(`CSV 未引用字段中包含裸 LF，偏移 ${index}。`)
    } else {
      field += character
    }
  }

  assert.equal(insideQuotes, false, 'CSV 不应包含未闭合引号。')
  if (field || row.length || afterQuote) {
    row.push(field)
    rows.push(row)
  }
  assert.deepEqual(rows[0], ['日期', '指标', '指标值', '单位'], 'CSV 表头应包含四个预期字段。')
  for (const parsedRow of rows.slice(1)) assert.equal(parsedRow.length, 4, '每条 CSV 记录应恰有四列。')
  return rows.slice(1)
}

function sortRows(rows) {
  return [...rows].sort((left, right) => JSON.stringify(left).localeCompare(JSON.stringify(right)))
}
