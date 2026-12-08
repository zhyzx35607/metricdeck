import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from '@playwright/test'

const workspace = process.cwd()
const baseUrl = process.env.METRICDECK_BASE_URL ?? 'http://127.0.0.1:5191'
const csvPath = resolve(workspace, 'public/examples/metric-targets-sales-defects.csv')
const downloadsPath = resolve(workspace, '.metric-targets-downloads')
const exportPath = resolve(workspace, '.metric-targets-export.html')
const server = await existingServer(baseUrl) ? null : spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', new URL(baseUrl).port || '5191', '--strictPort'],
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
  await page.clock.install({ time: new Date('2026-12-08T12:00:00Z') })

  await page.goto(baseUrl)
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(csvPath)
  await page.getByTestId('csv-date-column').selectOption('日期')
  await page.getByTestId('csv-period').selectOption('7')
  await page.getByTestId('csv-aggregation').selectOption('sum')
  await page.getByTestId('csv-measure-销售额').check()

  const salesCard = page.getByTestId('csv-kpi-销售额')
  await salesCard.waitFor({ state: 'visible' })
  assert.equal(parseDisplayedAmount(await salesCard.locator('.metric-value').innerText()), 960000, 'CSV 销售额记分卡应按求和口径汇总最近七天')

  await page.getByTestId('csv-target-open-销售额').click()
  const salesPanel = page.getByTestId('metric-goal-panel')
  await salesPanel.waitFor({ state: 'visible' })
  await salesPanel.getByTestId('metric-goal-period').selectOption('week')
  await salesPanel.getByTestId('metric-goal-target').fill('400000')
  await salesPanel.getByTestId('metric-goal-save').click()
  await assertGoal(salesPanel, '310,000', '400,000', '还差 90,000', '78%')
  assert.match(await salesPanel.innerText(), /求和/)

  await salesPanel.getByTestId('metric-goal-period').selectOption('month')
  await salesPanel.getByTestId('metric-goal-target').fill('1200000')
  await salesPanel.getByTestId('metric-goal-save').click()
  await assertGoal(salesPanel, '1,040,000', '1,200,000', '还差 160,000', '87%')
  await salesPanel.getByTestId('metric-goal-target').fill('0')
  await salesPanel.getByTestId('metric-goal-save').click()
  await assertGoal(salesPanel, '1,040,000', '0', '已超出目标 1,040,000', null)
  await salesPanel.getByTestId('metric-goal-target').fill('900000')
  await salesPanel.getByTestId('metric-goal-save').click()
  await assertGoal(salesPanel, '1,040,000', '900,000', '已超出目标 140,000', '116%')
  const salesMonthCard = page.getByTestId('csv-target-progress-销售额-month')
  await salesMonthCard.waitFor({ state: 'visible' })
  assert.match(await salesMonthCard.innerText(), /本月目标 · 求和[\s\S]*1,040,000[\s\S]*900,000[\s\S]*超额完成 140,000/)
  assert.equal(await salesMonthCard.locator('.target-scale-line').count(), 1, '销售额目标卡应显示目标线')
  await closeGoalPanel(page)

  await page.getByTestId('csv-measure-缺陷率').check()
  await page.getByTestId('csv-aggregation').selectOption('average')
  const defectCard = page.getByTestId('csv-kpi-缺陷率')
  await defectCard.waitFor({ state: 'visible' })
  assert.equal(parseDisplayedAmount(await defectCard.locator('.metric-value').innerText()), 2.86, 'CSV 缺陷率记分卡应按均值口径计算最近七天')

  await page.getByTestId('csv-target-open-缺陷率').click()
  const defectPanel = page.getByTestId('metric-goal-panel')
  await defectPanel.getByTestId('metric-goal-period').selectOption('month')
  await defectPanel.getByTestId('metric-goal-direction').selectOption('decrease')
  await defectPanel.getByTestId('metric-goal-target').fill('4')
  await defectPanel.getByTestId('metric-goal-save').click()
  await assertGoal(defectPanel, '3.13', '4', '已低于上限 0.88', null)
  await defectPanel.getByTestId('metric-goal-target').fill('2.5')
  await defectPanel.getByTestId('metric-goal-save').click()
  await assertGoal(defectPanel, '3.13', '2.5', '超过上限 0.63', null)
  const defectMonthCard = page.getByTestId('csv-target-progress-缺陷率-month')
  await defectMonthCard.waitFor({ state: 'visible' })
  assert.match(await defectMonthCard.innerText(), /本月目标 · 平均值[\s\S]*3.13[\s\S]*2.5[\s\S]*超过上限 0.63/)
  assert.equal(await defectMonthCard.locator('.target-scale-line').count(), 1, '缺陷率目标卡应显示目标上限线')
  assert.match(await salesMonthCard.innerText(), /本月目标 · 求和[\s\S]*1,040,000[\s\S]*900,000[\s\S]*超额完成 140,000/)
  assert.match(await defectPanel.innerText(), /平均值/)
  assert.equal(await defectPanel.getByTestId('metric-goal-completion').count(), 0, '降低型目标不应套用提高型完成比例')

  await defectPanel.getByTestId('metric-goal-period').selectOption('week')
  await defectPanel.getByTestId('metric-goal-direction').selectOption('decrease')
  await defectPanel.getByTestId('metric-goal-target').fill('1.5')
  await defectPanel.getByTestId('metric-goal-save').click()
  await assertGoal(defectPanel, '2.1', '1.5', '超过上限 0.6', null)
  await defectPanel.getByTestId('metric-goal-period').selectOption('month')
  await assertGoal(defectPanel, '3.13', '2.5', '超过上限 0.63', null)
  await closeGoalPanel(page)

  await page.reload()
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-name').waitFor({ state: 'visible' })
  await page.getByTestId('csv-target-open-缺陷率').click()
  const restoredDefectPanel = page.getByTestId('metric-goal-panel')
  await restoredDefectPanel.getByTestId('metric-goal-period').selectOption('week')
  await assertInput(restoredDefectPanel.getByTestId('metric-goal-target'), '1.5')
  await assertInput(restoredDefectPanel.getByTestId('metric-goal-direction'), 'decrease')
  await assertGoal(restoredDefectPanel, '2.1', '1.5', '超过上限 0.6', null)
  await closeGoalPanel(page)

  await page.getByTestId('csv-target-open-销售额').click()
  const restoredSalesPanel = page.getByTestId('metric-goal-panel')
  await restoredSalesPanel.getByTestId('metric-goal-period').selectOption('month')
  await assertGoal(restoredSalesPanel, '1,040,000', '900,000', '已超出目标 140,000', '116%')
  assert.match(await restoredSalesPanel.innerText(), /统计口径：求和/)
  await restoredSalesPanel.getByTestId('metric-goal-period').selectOption('week')
  await assertGoal(restoredSalesPanel, '310,000', '400,000', '还差 90,000', '78%')
  await closeGoalPanel(page)

  await page.getByTestId('csv-aggregation').selectOption('average')
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('csv-export-html').click()
  ])
  await download.saveAs(exportPath)
  const html = await readFile(exportPath, 'utf8')
  assert.match(html, /缺陷率/)
  assert.match(html, /越低越好/)
  assert.match(html, /平均值/)
  assert.match(html, /2\.5/)
  assert.match(html, /超过上限 0\.63/)
  assert.match(html, /2026-12-01/)

  const exportedPage = await context.newPage()
  await exportedPage.goto(pathToFileURL(exportPath).href)
  const goalSnapshot = exportedPage.locator('.goal-snapshot')
  await goalSnapshot.waitFor({ state: 'visible' })
  const exportedGoalText = await goalSnapshot.innerText()
  assert.match(exportedGoalText, /缺陷率/)
  assert.match(exportedGoalText, /本月 · 2026-12-01 至 2026-12-31/)
  assert.match(exportedGoalText, /统计口径：平均值/)
  assert.match(exportedGoalText, /3\.13/)
  assert.match(exportedGoalText, /2\.5/)
  assert.match(exportedGoalText, /超过上限 0\.63/)
  assert.match(exportedGoalText, /销售额/)
  assert.match(exportedGoalText, /统计口径：求和/)
  assert.match(exportedGoalText, /1,040,000/)
  assert.match(exportedGoalText, /超额完成 140,000/)

  console.log('指标目标烟测通过：CSV 导入、求和与均值、零目标、超额完成、超过上限、周/月切换、刷新恢复、目标线和离线 HTML 报告一致。')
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

async function closeGoalPanel(page) {
  await page.getByRole('button', { name: '关闭目标设置' }).click()
}

async function assertGoal(panel, current, target, gap, completion) {
  assert.match(await panel.getByTestId('metric-goal-current').innerText(), new RegExp(escapeRegExp(current)))
  assert.match(await panel.getByTestId('metric-goal-target-value').innerText(), new RegExp(escapeRegExp(target)))
  assert.match(await panel.getByTestId('metric-goal-gap').innerText(), new RegExp(escapeRegExp(gap)))
  if (completion === null) {
    assert.equal(await panel.getByTestId('metric-goal-completion').count(), 0)
  } else {
    assert.match(await panel.getByTestId('metric-goal-completion').innerText(), new RegExp(completion))
  }
}

async function assertInput(locator, value) {
  assert.equal(await locator.inputValue(), value)
}

function parseDisplayedAmount(text) {
  const value = Number(text.replaceAll(',', '').match(/-?\d+(?:\.\d+)?/)?.[0])
  assert.ok(Number.isFinite(value), `无法读取指标数值：${text}`)
  return value
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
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
      throw new Error(`Vite 提前退出，代码 ${child.exitCode}。`)
    }
    if (await existingServer(url)) return
    await delay(250)
  }
  throw new Error(`MetricDeck 未能在 30 秒内启动：${url}`)
}
