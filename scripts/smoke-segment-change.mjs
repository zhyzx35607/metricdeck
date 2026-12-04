import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from '@playwright/test'

const workspace = process.cwd()
const baseUrl = process.env.METRICDECK_BASE_URL ?? 'http://127.0.0.1:5189'
const csvPath = resolve(workspace, 'public/examples/segment-change-sales.csv')
const downloadsPath = resolve(workspace, '.segment-change-downloads')
const exportPath = resolve(workspace, '.segment-change-export.csv')
const server = await existingServer(baseUrl) ? null : spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', new URL(baseUrl).port || '5173', '--strictPort'],
  { cwd: workspace, stdio: 'ignore' }
)
let browser

try {
  await waitForServer(baseUrl, server)
  await mkdir(downloadsPath, { recursive: true })
  const launchOptions = { headless: true, downloadsPath }
  if (process.env.METRICDECK_CHROMIUM_PATH) launchOptions.executablePath = process.env.METRICDECK_CHROMIUM_PATH
  browser = await chromium.launch(launchOptions)
  const context = await browser.newContext({ acceptDownloads: true })
  const page = await context.newPage()

  await page.goto(baseUrl)
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(csvPath)
  await page.getByTestId('csv-date-column').selectOption('date')
  await page.getByTestId('csv-measure-revenue').check()
  await page.getByTestId('segment-change-open-revenue').click()

  await page.getByTestId('segment-change-date-column').selectOption('date')
  await page.getByTestId('segment-change-current-period').selectOption('2026-05')
  await page.getByTestId('segment-change-comparison-period').selectOption('2026-04')
  await page.getByTestId('segment-change-dimension').selectOption('region')
  await page.getByTestId('segment-change-chart').waitFor({ state: 'visible' })
  assert.equal(await page.getByTestId('segment-change-chart').locator('rect').count(), 5, 'chart should rank all five regions')
  const summaryValues = await page.locator('.change-summary .summary-stat strong').allInnerTexts()
  assert.deepEqual(summaryValues.map(parseDisplayedNumber), [305, 340, -35], 'current, comparison, and total values')

  const expected = new Map([
    ['North', -30],
    ['South', 40],
    ['East', -60],
    ['Central', -40],
    ['West', 55]
  ])
  const table = page.getByTestId('segment-contribution-North').locator('xpath=ancestor::table')
  const headers = await table.locator('thead th').allInnerTexts()
  const contributionIndex = headers.findIndex(header => /contribution/i.test(header))
  assert.notEqual(contributionIndex, -1, `Could not find contribution column in: ${headers.join(', ')}`)

  let contributionTotal = 0
  for (const [segment, value] of expected) {
    const row = page.getByTestId(`segment-contribution-${segment}`)
    await row.waitFor({ state: 'visible' })
    const contributionText = await row.locator('td').nth(contributionIndex - 1).innerText()
    assert.equal(parseDisplayedNumber(contributionText), value, `${segment} contribution`)
    contributionTotal += parseDisplayedNumber(contributionText)
  }

  const displayedChange = parseDisplayedNumber(await page.getByTestId('segment-change-total-change').innerText())
  assert.equal(displayedChange, -35, 'displayed total change')
  assert.equal(contributionTotal, displayedChange, 'segment contributions must sum to total change')

  await page.getByTestId('segment-drill-East').click()
  const drillThrough = page.getByTestId('segment-drillthrough')
  await drillThrough.waitFor({ state: 'visible' })
  assert.match(await drillThrough.innerText(), /Gadget/)
  assert.match(await drillThrough.innerText(), /2026-04-14/)

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('segment-change-export-csv').click()
  ])
  await download.saveAs(exportPath)
  const exported = parseCsv(await readFile(exportPath, 'utf8'))
  const exportedHeaders = exported[0]?.map(value => value.toLowerCase()) ?? []
  const segmentIndex = exportedHeaders.findIndex(header => header.includes('segment'))
  const exportContributionIndex = exportedHeaders.findIndex(header => header.includes('contribution'))
  assert.notEqual(segmentIndex, -1, 'CSV should include the segment column')
  assert.notEqual(exportContributionIndex, -1, 'CSV should include contribution values')
  for (const [segment, value] of expected) {
    const row = exported.find(record => record[segmentIndex] === segment)
    assert.ok(row, `CSV should include ${segment}`)
    assert.equal(parseDisplayedNumber(row[exportContributionIndex]), value, `${segment} CSV contribution`)
  }
  const totalRow = exported.find(record => record[segmentIndex] === 'TOTAL')
  assert.ok(totalRow, 'CSV should include a total row')
  assert.equal(parseDisplayedNumber(totalRow[exportContributionIndex]), -35, 'CSV total contribution')

  await page.getByTestId('segment-change-save-card').click()
  await page.getByTestId('dashboard-views').waitFor({ state: 'visible' })
  await page.locator('[data-testid^="view-card-segment-change-"]').waitFor({ state: 'visible' })
  const savedViews = await page.evaluate(() => JSON.parse(localStorage.getItem('metricdeck.dashboard-views.v1') ?? '[]'))
  assert.ok(savedViews.some(view => view.cards.some(card => card.kind === 'segment-change' && card.analysis.totalChange === -35)), 'dashboard should save the contribution card')

  console.log('Segment change smoke passed: May vs April revenue by region totals -35 and contributions reconcile.')
  await context.close()
} finally {
  await browser?.close()
  if (server && server.exitCode === null) {
    server.kill('SIGTERM')
    await Promise.race([new Promise(resolveExit => server.once('exit', resolveExit)), delay(2_000)])
    if (server.exitCode === null) server.kill('SIGKILL')
  }
  await rm(downloadsPath, { recursive: true, force: true })
  await rm(exportPath, { force: true })
}

function parseDisplayedNumber(text) {
  const match = text.trim().replace(/[−–]/g, '-').match(/[+-]?\s*\d[\d,]*(?:\.\d+)?/)
  const value = Number(match?.[0].replace(/[\s,]/g, ''))
  assert.ok(Number.isFinite(value), `Expected a numeric value, received "${text}"`)
  return value
}

function parseCsv(text) {
  const rows = []
  let row = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        cell += '"'
        index += 1
      } else quoted = !quoted
    } else if (char === ',' && !quoted) {
      row.push(cell)
      cell = ''
    } else if ((char === '\n' || char === '\r') && !quoted) {
      row.push(cell)
      if (row.some(value => value !== '')) rows.push(row)
      row = []
      cell = ''
      if (char === '\r' && text[index + 1] === '\n') index += 1
    } else cell += char
  }
  if (cell || row.length) rows.push([...row, cell])
  return rows
}

async function existingServer(url) {
  try {
    return (await fetch(url)).ok
  } catch {
    return false
  }
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (child?.exitCode !== null && child?.exitCode !== undefined) {
      throw new Error(`Vite exited before becoming ready (code ${child.exitCode}).`)
    }
    if (await existingServer(url)) return
    await delay(250)
  }
  throw new Error(`MetricDeck did not start at ${url} within 30 seconds.`)
}
