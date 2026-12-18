import assert from 'node:assert/strict'
import { once } from 'node:events'
import { constants } from 'node:fs'
import { access, mkdtemp, readFile } from 'node:fs/promises'
import { createServer as createNetServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, errors, expect } from '@playwright/test'
import { createServer } from 'vite'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const evidenceRoot = await mkdtemp(join(tmpdir(), 'metricdeck-chart-data-'))
const contexts = []
const runtimeErrors = []
const frozenTime = new Date('2026-12-14T12:00:00Z')
const dateHeader = '=日期, "自然日"\n日历'
const metricHeader = '+收入, "精度"\n明细'
const dimensionHeader = '-业务线, "区域"\n分类'
const specialRegion = '@华东, "直营"\n一线'
const dangerousTexts = new Set([dateHeader, metricHeader, dimensionHeader, specialRegion])
const scopeLabel = '图表聚合数据（非原始明细）'
const specialSum = 1234.56789012345 - 0.000000123456789
const daySum = 0.1 + 0.2
let browser
let server

console.log(`[smoke] Evidence: ${evidenceRoot}`)

try {
  const executablePath = process.env.METRICDECK_CHROMIUM_PATH || chromium.executablePath()
  await access(executablePath, constants.X_OK).catch(() => {
    throw new Error(`Installed Chromium is unavailable at ${executablePath}; set METRICDECK_CHROMIUM_PATH to an executable. This smoke never downloads browsers.`)
  })
  const port = await reservePort()
  server = await createServer({
    root: workspace,
    logLevel: 'error',
    server: { host: '127.0.0.1', port, strictPort: true, open: false }
  })
  await server.listen()
  const address = server.httpServer?.address()
  assert.ok(address && typeof address === 'object', 'Vite dev server must expose its ephemeral port.')
  const baseUrl = `http://127.0.0.1:${address.port}`
  console.log(`[smoke] Vite dev server: ${baseUrl}`)
  browser = await chromium.launch({ headless: true, executablePath })

  const scenarioPage = await newPage(baseUrl)
  await scenarioPage.getByTestId('scenario-revenue-example').click()
  await expect.poll(() => scenarioPage.evaluate(() => {
    return JSON.parse(localStorage.getItem('metricdeck.business-event-dashboard.v1') ?? 'null')?.id
  })).toBe('revenue-example')
  await scenarioPage.getByTestId('formula-builder-open').click()
  await scenarioPage.getByTestId('formula-label').fill('Revenue per order')
  await scenarioPage.getByTestId('formula-metric-search').fill('季度收入')
  await scenarioPage.getByTestId('formula-metric-metric-revenue').click()
  await scenarioPage.getByTestId('formula-operator-divide').click()
  await scenarioPage.getByTestId('formula-metric-search').fill('季度订单')
  await scenarioPage.getByTestId('formula-metric-metric-orders').click()
  await expect(scenarioPage.getByTestId('formula-expression')).toHaveValue('{metric-revenue} / {metric-orders}')
  await scenarioPage.getByTestId('formula-format').selectOption('currency')
  await scenarioPage.getByTestId('formula-save').click()
  await scenarioPage.getByTestId('csv-scorecards-open').click()
  await scenarioPage.getByTestId('derived-view-measure-derived-revenue-per-order').check()
  await scenarioPage.getByTestId('dashboard-view-open').click()
  const scenarioCard = scenarioPage.getByTestId('view-card-chart-derived-revenue-per-order')
  const scenarioPoints = [
    { date: '', label: '第 2 期', value: 280000 / 3050 },
    { date: '', label: '第 3 期', value: 640000 / 7000 },
    { date: '', label: '第 4 期', value: 720000 / 8000 }
  ]
  await assertChartTableAndCsv(scenarioPage, scenarioCard, scenarioPoints, {
    metric: 'Revenue per order',
    aggregation: '派生计算（场景指标）',
    dimension: '不适用（场景指标）',
    dimensionValue: '不适用（场景指标）'
  }, 'scenario-derived')
  await expect(scenarioCard.getByTestId('dashboard-chart-data')).toContainText('无日期时保留周期标签')
  await assertCollapsePreservesState(scenarioPage, scenarioCard)
  await scenarioPage.screenshot({ path: join(evidenceRoot, 'scenario-chart-data.png'), fullPage: true })
  console.log('[smoke] Real scenario and formula-builder chart/table/download passed.')

  const csvPage = await newPage(baseUrl)
  await csvPage.getByTestId('csv-scorecards-open').click()
  const fixtureRows = [
    [dateHeader, metricHeader, dimensionHeader],
    ['2026-11-20', '1.23456789012345', specialRegion],
    ['2026-12-08', '0.1', specialRegion],
    ['2026-12-08', '0.2', specialRegion],
    ['2026-12-09', '0', specialRegion],
    ['2026-12-11', '1234.56789012345', specialRegion],
    ['2026-12-11', '-0.000000123456789', specialRegion],
    ['2026-12-12', '', specialRegion],
    ['2026-12-14', '-12.3456789012345', specialRegion],
    ['2026-12-08', '5000', '华西'],
    ['2026-12-14', '999', '华西'],
    ['2026-10-01', '7', '无当前值'],
    ['2026-12-14', '', '无当前值']
  ]
  const fixture = fixtureRows.map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(',')).join('\r\n')
  await csvPage.getByTestId('csv-file-input').setInputFiles({
    name: 'chart-data-precision.csv', mimeType: 'text/csv', buffer: Buffer.from(fixture)
  })
  await expect(csvPage.getByTestId('csv-file-name')).toContainText('chart-data-precision.csv · 12 行')
  await csvPage.getByTestId('csv-date-column').selectOption(dateHeader)
  await csvPage.getByTestId('csv-measure-' + metricHeader).check()
  await csvPage.getByTestId('csv-aggregation').selectOption('sum')
  await csvPage.getByTestId('csv-period').selectOption('30')
  await csvPage.getByTestId('csv-moving-average-window').selectOption('0')
  await csvPage.getByTestId('monthly-target-dimension').selectOption(dimensionHeader)
  await csvPage.getByTestId('monthly-target-region').selectOption('')
  await csvPage.getByTestId('dashboard-view-open').click()
  const csvCard = csvPage.getByTestId('view-card-chart-' + metricHeader)
  const csvContext = {
    metric: metricHeader, dateColumn: dateHeader, aggregation: '求和',
    dimension: dimensionHeader, dimensionValue: '全部'
  }
  await assertChartTableAndCsv(csvPage, csvCard, datedPoints([
    ['2026-11-20', 1.23456789012345], ['2026-12-08', daySum + 5000],
    ['2026-12-09', 0], ['2026-12-11', specialSum], ['2026-12-14', -12.3456789012345 + 999]
  ]), csvContext, 'all-business-30-day-sum')
  await csvPage.screenshot({ path: join(evidenceRoot, 'unfiltered-30-day-table.png'), fullPage: true })

  await csvPage.getByTestId('monthly-target-region').selectOption(specialRegion)
  csvContext.dimensionValue = specialRegion
  const sevenDaySums = datedPoints([
    ['2026-12-08', daySum], ['2026-12-09', 0],
    ['2026-12-11', specialSum], ['2026-12-14', -12.3456789012345]
  ])
  await assertChartTableAndCsv(csvPage, csvCard, [
    ...datedPoints([['2026-11-20', 1.23456789012345]]), ...sevenDaySums
  ], csvContext, 'filtered-30-day-sum')
  await csvPage.getByTestId('csv-period').selectOption('7')
  await assertChartTableAndCsv(csvPage, csvCard, sevenDaySums, csvContext, 'filtered-7-day-sum')
  await assertCollapsePreservesState(csvPage, csvCard)
  await csvPage.screenshot({ path: join(evidenceRoot, 'filtered-precision-table.png'), fullPage: true })

  await csvPage.getByTestId('csv-aggregation').selectOption('count')
  await assertChartTableAndCsv(csvPage, csvCard, datedPoints([
    ['2026-12-08', 2], ['2026-12-09', 1], ['2026-12-11', 2], ['2026-12-14', 1]
  ]), { ...csvContext, aggregation: '计数' }, 'filtered-7-day-count')
  await csvPage.getByTestId('csv-aggregation').selectOption('average')
  await assertChartTableAndCsv(csvPage, csvCard, datedPoints([
    ['2026-12-08', daySum / 2], ['2026-12-09', 0],
    ['2026-12-11', specialSum / 2], ['2026-12-14', -12.3456789012345]
  ]), { ...csvContext, aggregation: '平均值' }, 'filtered-7-day-average')
  console.log('[smoke] Business/date filters, SUM/COUNT/AVG, escaping, formula protection and raw precision passed.')

  await csvPage.getByTestId('csv-aggregation').selectOption('sum')
  await csvPage.getByTestId('csv-moving-average-window').selectOption('7')
  await csvPage.getByTestId('csv-missing-date-policy').selectOption('leave')
  const gappedPoints = datedPoints([
    ['2026-12-08', daySum], ['2026-12-09', 0], ['2026-12-10', null],
    ['2026-12-11', specialSum], ['2026-12-12', null],
    ['2026-12-13', null], ['2026-12-14', -12.3456789012345]
  ])
  await assertChartTableAndCsv(csvPage, csvCard, gappedPoints, csvContext, 'missing-values-leave')
  await csvPage.getByTestId('csv-missing-date-policy').selectOption('zero')
  await assertChartTableAndCsv(csvPage, csvCard, gappedPoints, csvContext, 'missing-values-zero-policy')
  await csvPage.screenshot({ path: join(evidenceRoot, 'missing-versus-zero.png'), fullPage: true })

  await csvPage.getByTestId('csv-moving-average-window').selectOption('0')
  await csvPage.getByTestId('monthly-target-region').selectOption('无当前值')
  await expect.poll(() => readChartPoints(csvCard)).toEqual([])
  await ensureDataOpen(csvCard)
  const emptyState = csvCard.getByTestId('dashboard-chart-data-empty')
  await expect(emptyState).toHaveText('当前图表暂无有效数据，请调整筛选或时间范围。')
  await expect(emptyState).toHaveAttribute('role', 'status')
  await expect(csvCard.getByTestId('dashboard-chart-data-table')).toHaveCount(0)
  const emptyDownload = csvCard.getByTestId('dashboard-chart-data-download')
  await expect(emptyDownload).toBeDisabled()
  await Promise.all([
    assert.rejects(csvPage.waitForEvent('download', { timeout: 600 }), errors.TimeoutError),
    emptyDownload.evaluate(button => button.click())
  ])
  await csvPage.screenshot({ path: join(evidenceRoot, 'empty-chart-data.png'), fullPage: true })
  await assertCollapsePreservesState(csvPage, csvCard)
  assert.deepEqual(runtimeErrors, [], `Browser runtime errors:\n${runtimeErrors.join('\n')}`)
  console.log('[smoke] Missing values remain blank, real zero stays numeric, empty charts cannot download.')
  console.log('[smoke] Chart data CSV smoke passed with no console.error, pageerror or HTTP 5xx.')
} catch (error) {
  for (const [contextIndex, context] of contexts.entries()) {
    for (const [pageIndex, page] of context.pages().entries()) {
      await page.screenshot({ path: join(evidenceRoot, `failure-${contextIndex}-${pageIndex}.png`), fullPage: true }).catch(() => {})
    }
  }
  if (runtimeErrors.length) console.error(`[smoke] Browser errors:\n${runtimeErrors.join('\n')}`)
  throw error
} finally {
  try {
    await Promise.all(contexts.map(context => context.close()))
  } finally {
    try {
      await browser?.close()
    } finally {
      await server?.close()
    }
  }
}

async function reservePort() {
  const reservation = createNetServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object', 'Unable to reserve a Vite dev server port.')
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))
  return address.port
}

async function newPage(baseUrl) {
  const context = await browser.newContext({
    acceptDownloads: true, viewport: { width: 1920, height: 1080 }, timezoneId: 'UTC'
  })
  contexts.push(context)
  context.on('page', page => {
    page.on('console', message => {
      if (message.type() === 'error') runtimeErrors.push(`console.error ${page.url()}: ${message.text()}`)
    })
    page.on('pageerror', error => runtimeErrors.push(`pageerror ${page.url()}: ${error.message}`))
    page.on('response', response => {
      if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()} ${response.url()}`)
    })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  await page.clock.install({ time: frozenTime })
  await page.clock.setFixedTime(frozenTime)
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  return page
}

function datedPoints(rows) {
  return rows.map(([date, value]) => ({ date, label: date, value }))
}

async function readChartPoints(card) {
  const raw = await card.getAttribute('data-chart-points')
  assert.ok(raw, 'The actual chart series must be exposed for independent comparison.')
  return JSON.parse(raw).map(({ date, label, value }) => ({ date, label, value }))
}

async function ensureDataOpen(card) {
  const toggle = card.getByTestId('dashboard-chart-data-toggle')
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(card.getByTestId('dashboard-chart-data')).toBeVisible()
}

async function assertChartTableAndCsv(page, card, points, context, description) {
  await expect(card).toBeVisible()
  await expect.poll(() => readChartPoints(card), { message: `${description}: fixture must match the actual chart` }).toEqual(points)
  await expect(card.locator('circle.chart-dot, rect.chart-bar')).toHaveCount(points.filter(point => point.value !== null).length)
  await ensureDataOpen(card)
  const headers = [context.dateColumn || '日期', '数据点', '指标', '数值', '聚合方式', '筛选维度', '筛选值', '数据范围']
  const rows = points.map(point => [
    point.date, point.label, context.metric, point.value, context.aggregation,
    context.dimension || '全部', context.dimensionValue || '全部', scopeLabel
  ])
  const table = card.getByTestId('dashboard-chart-data-table')
  await expect(table).toBeVisible()
  assert.equal(await table.evaluate(element => element.tagName), 'TABLE', 'Data must use a native table, not a modal or imitation table.')
  assert.deepEqual(await table.locator('thead th').allTextContents(), headers, `${description}: table headers`)
  const actualRows = await table.locator('tbody tr').evaluateAll(elements => elements.map(element => [...element.querySelectorAll('td')].map(cell => cell.textContent)))
  assert.deepEqual(actualRows, rows.map(row => row.map(cell => cell === null ? '' : String(cell))), `${description}: chart/table raw values and filter context`)
  await expect(card.getByTestId('dashboard-chart-data')).toContainText(scopeLabel)
  const button = card.getByTestId('dashboard-chart-data-download')
  await expect(button).toBeEnabled()
  const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
  assert.match(download.suggestedFilename(), /\.csv$/u)
  const destination = join(evidenceRoot, `${description}.csv`)
  await download.saveAs(destination)
  assert.equal(await download.failure(), null, `${description}: download must succeed`)
  const contents = await readFile(destination)
  assert.deepEqual([...contents.subarray(0, 3)], [0xEF, 0xBB, 0xBF], `${description}: UTF-8 BOM`)
  const parsed = parseDownloadedCsv(contents.toString('utf8').slice(1))
  const expectedCsv = [headers, ...rows].map(row => row.map(cell => {
    if (cell === null) return ''
    return dangerousTexts.has(cell) ? `'${cell}` : String(cell)
  }))
  assert.deepEqual(parsed, expectedCsv, `${description}: downloaded CSV must independently match fixture, chart and table`)
  for (const record of parsed) assert.equal(record.length, headers.length, `${description}: CSV column count`)
  if (context.metric === metricHeader) {
    assert.equal(parsed[0][0], `'${dateHeader}`, 'Formula-like date headers must be protected.')
    assert.equal(parsed[1][2], `'${metricHeader}`, 'Formula-like metric names must be protected.')
    assert.equal(parsed[1][5], `'${dimensionHeader}`, 'Formula-like dimensions must be protected.')
    assert.ok(contents.toString('utf8').includes('""'), 'Embedded quotes must be doubled.')
    if (context.dimensionValue === specialRegion) assert.equal(parsed[1][6], `'${specialRegion}`, 'Formula-like filter values must be protected.')
  }
}

async function assertCollapsePreservesState(page, card) {
  const beforePoints = await readChartPoints(card)
  const beforeStorage = await page.evaluate(() => Object.fromEntries(Object.entries(localStorage)))
  const beforeFilters = await page.locator('[data-testid="csv-dashboard"] select').evaluateAll(elements => elements.map(element => [element.dataset.testid || element.id, element.value]))
  const toggle = card.getByTestId('dashboard-chart-data-toggle')
  await ensureDataOpen(card)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(card.getByTestId('dashboard-chart-data')).toHaveCount(0)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  assert.deepEqual(await readChartPoints(card), beforePoints, 'Collapse/reopen must not change actual chart points.')
  assert.deepEqual(await page.evaluate(() => Object.fromEntries(Object.entries(localStorage))), beforeStorage, 'Collapse/reopen must not mutate stored filters or dashboard state.')
  assert.deepEqual(await page.locator('[data-testid="csv-dashboard"] select').evaluateAll(elements => elements.map(element => [element.dataset.testid || element.id, element.value])), beforeFilters, 'Collapse/reopen must preserve all visible filters.')
}

function parseDownloadedCsv(source) {
  const records = []
  let record = []
  let field = ''
  let quoted = false
  let closedQuote = false
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index]
    if (quoted) {
      if (character !== '"') field += character
      else if (source[index + 1] === '"') {
        field += '"'
        index += 1
      } else {
        quoted = false
        closedQuote = true
      }
      continue
    }
    if (character === ',') {
      record.push(field)
      field = ''
      closedQuote = false
    } else if (character === '\r') {
      assert.equal(source[index + 1], '\n', 'CSV record separators must use CRLF outside quoted fields.')
      record.push(field)
      records.push(record)
      record = []
      field = ''
      closedQuote = false
      index += 1
    } else {
      assert.notEqual(character, '\n', 'Unquoted bare LF is not a valid record separator.')
      assert.equal(closedQuote, false, 'Characters after a closing quote must be a delimiter or CRLF.')
      if (character === '"') {
        assert.equal(field, '', 'Quoted fields must begin with a quote.')
        quoted = true
      } else field += character
    }
  }
  assert.equal(quoted, false, 'Downloaded CSV must not contain an unterminated quoted field.')
  if (field || record.length || closedQuote) {
    record.push(field)
    records.push(record)
  }
  return records
}
