import assert from 'node:assert/strict'
import { spawn, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { constants } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium, expect, type Browser } from '@playwright/test'

type DateRange = { startDate: string; endDate: string }
type Expected = {
  currentValue: number | null
  previousValue: number | null
  difference: number | null
  percentChange: number | null
  unavailableReason: string | null
}
type Fixture = {
  dateColumn: string
  measureColumn: string
  aggregation: string
  scenarios: { id: string; label: string; csv: string; currentRange: DateRange; previousRange: DateRange; expected: Expected }[]
}

const workspace = resolve(import.meta.dirname, '..')
const fixture: Fixture = JSON.parse(await readFile(resolve(workspace, 'examples/period_compare/fixture.json'), 'utf8'))
assert.equal(fixture.aggregation, 'sum')
assert.deepEqual(fixture.scenarios.map(({ id }) => id).sort(), ['falling', 'flat', 'missing-previous', 'rising'])
const temporaryDirectory = await mkdtemp(resolve(tmpdir(), 'metricdeck-period-compare-'))
const runtimeErrors: string[] = []
let server: ChildProcess | undefined
let browser: Browser | undefined
let serverOutput = ''
let serverError: Error | undefined

try {
  const port = await availablePort()
  const baseUrl = `http://127.0.0.1:${port}`
  server = spawn(process.execPath, [resolve(workspace, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], {
    cwd: workspace, stdio: ['ignore', 'pipe', 'pipe']
  })
  server.on('error', error => { serverError = error })
  server.stdout?.on('data', chunk => { serverOutput += chunk.toString() })
  server.stderr?.on('data', chunk => { serverOutput += chunk.toString() })
  await waitForServer(baseUrl, server)

  const executablePath = process.env.METRICDECK_CHROMIUM_PATH ?? process.env.CHROMIUM_PATH ?? chromium.executablePath()
  await access(executablePath, constants.X_OK).catch(() => {
    throw new Error(`找不到已有 Chromium：${executablePath}；请设置 PLAYWRIGHT_BROWSERS_PATH 或 METRICDECK_CHROMIUM_PATH。烟测不会下载浏览器。`)
  })
  browser = await chromium.launch({ headless: true, executablePath })
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } })
  context.on('page', page => {
    page.on('console', message => {
      if (message.type() === 'error') runtimeErrors.push(`console.error: ${message.text()}`)
    })
    page.on('pageerror', error => runtimeErrors.push(`pageerror: ${error.message}`))
    page.on('response', response => {
      if (response.status() >= 500) runtimeErrors.push(`HTTP ${response.status()}: ${response.url()}`)
    })
  })
  const page = await context.newPage()
  page.setDefaultTimeout(20_000)
  page.setDefaultNavigationTimeout(90_000)

  for (const scenario of fixture.scenarios) {
    const currentValue = sumCsvRange(scenario.csv, scenario.currentRange)
    const previousValue = sumCsvRange(scenario.csv, scenario.previousRange)
    const difference = currentValue === null || previousValue === null ? null : currentValue - previousValue
    const percentChange = difference === null || previousValue === null || previousValue === 0 ? null : difference / Math.abs(previousValue) * 100
    const { unavailableReason, ...expectedNumbers } = scenario.expected
    assert.deepEqual({ currentValue, previousValue, difference, percentChange }, expectedNumbers, `${scenario.id}: 独立 CSV 求和与固定预期不符`)

    const csvPath = resolve(temporaryDirectory, `${scenario.id}.csv`)
    await writeFile(csvPath, `${scenario.csv}\n`)
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('csv-scorecards-open').click()
    await page.getByTestId('csv-file-input').setInputFiles(csvPath)
    await page.getByTestId('csv-date-column').selectOption(fixture.dateColumn)
    await page.getByTestId(`csv-measure-${fixture.measureColumn}`).check()
    await page.getByTestId('csv-aggregation').selectOption(fixture.aggregation)
    await page.getByTestId('period-comparison-open').click()
    await expect(page.getByTestId('period-comparison')).toBeVisible()
    await expect(page.getByTestId('period-date-column')).toHaveValue(fixture.dateColumn)
    await expect(page.getByTestId('period-measure-column')).toHaveValue(fixture.measureColumn)
    await expect(page.getByTestId('period-aggregation')).toContainText('求和')
    await page.getByTestId('period-current-start').fill(scenario.currentRange.startDate)
    await page.getByTestId('period-current-end').fill(scenario.currentRange.endDate)
    await page.getByTestId('period-previous-start').fill(scenario.previousRange.startDate)
    await page.getByTestId('period-previous-end').fill(scenario.previousRange.endDate)

    const fields = [
      ['period-current-total', scenario.expected.currentValue, 'value'],
      ['period-previous-total', scenario.expected.previousValue, 'value'],
      ['period-change', scenario.expected.difference, 'difference'],
      ['period-change-percent', scenario.expected.percentChange, 'percent']
    ] as const
    const observed: string[] = []
    for (const [testId, expectedValue, kind] of fields) {
      const expectedText = expectedValue === null
        ? kind === 'value' ? /^(?:暂无数据|无数据)$/ : /^(?:—|不可比较|无数据)$/
        : `${kind !== 'value' && expectedValue > 0 ? '+' : ''}${expectedValue.toLocaleString('zh-CN', { maximumFractionDigits: kind === 'percent' ? 1 : 2 })}${kind === 'percent' ? '%' : ''}`
      const locator = page.getByTestId(testId)
      await expect(locator, `${scenario.id}: ${testId}`).toHaveText(expectedText)
      observed.push((await locator.innerText()).trim())
    }
    if (unavailableReason) await expect(page.getByTestId('period-previous-no-data')).toBeVisible()
    console.log(`[${scenario.label}] UI 本期 ${observed[0]}，上期 ${observed[1]}，差额 ${observed[2]}，变化比例 ${observed[3]}；独立 CSV 求和 ${currentValue}/${previousValue ?? '暂无数据'}`)
  }
  assert.deepEqual(runtimeErrors, [], `浏览器运行错误：\n${runtimeErrors.join('\n')}`)
  console.log('console.error=0, pageerror=0, HTTP5xx=0')
} finally {
  try {
    await browser?.close()
  } finally {
    try {
      await stopServer(server)
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true })
    }
  }
}
console.log('smoke_metricdeck_period_compare: passed')

function sumCsvRange(csv: string, range: DateRange): number | null {
  const [header, ...lines] = csv.trim().split(/\r?\n/)
  const columns = header!.split(',')
  const dateIndex = columns.indexOf(fixture.dateColumn)
  const measureIndex = columns.indexOf(fixture.measureColumn)
  assert.ok(dateIndex >= 0 && measureIndex >= 0, 'CSV 必须包含日期和数值字段')
  const values = lines.flatMap(line => {
    const cells = line.split(',')
    const date = cells[dateIndex]!
    const rawValue = cells[measureIndex]?.trim()
    if (date < range.startDate || date > range.endDate || !rawValue) return []
    const value = Number(rawValue)
    return Number.isFinite(value) ? [value] : []
  })
  return values.length ? values.reduce((total, value) => total + value, 0) : null
}

async function availablePort(): Promise<number> {
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object')
  await new Promise<void>((resolvePort, reject) => reservation.close(error => error ? reject(error) : resolvePort()))
  return address.port
}

async function waitForServer(url: string, child: ChildProcess): Promise<void> {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (serverError) throw serverError
    if (child.exitCode !== null || child.signalCode !== null) throw new Error(`Vite dev 提前退出：\n${serverOutput}`)
    const response = await fetch(url, { signal: AbortSignal.timeout(1_000) }).catch(() => null)
    if (response?.ok) return
    if (response && response.status >= 500) throw new Error(`Vite dev HTTP ${response.status}：\n${serverOutput}`)
    await delay(150)
  }
  throw new Error(`Vite dev 启动超时：${url}\n${serverOutput}`)
}

async function stopServer(child?: ChildProcess): Promise<void> {
  if (!child || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  if (!await Promise.race([exited.then(() => true), delay(2_000, undefined, { ref: false }).then(() => false)])) {
    child.kill('SIGKILL')
    await exited
  }
}
