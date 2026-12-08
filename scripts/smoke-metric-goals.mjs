import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, readFile, rm } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'
import { chromium } from '@playwright/test'

const workspace = process.cwd()
const baseUrl = process.env.METRICDECK_BASE_URL ?? 'http://127.0.0.1:5190'
const downloadsPath = resolve(workspace, '.metric-goals-downloads')
const exportPath = resolve(workspace, '.metric-goals-export.html')
const server = await existingServer(baseUrl) ? null : spawn(
  process.execPath,
  ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', new URL(baseUrl).port || '5190', '--strictPort'],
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
  await page.getByTestId('scenario-revenue-example').click()
  await openMetric(page, 'metric-revenue')
  const panel = page.getByTestId('metric-goal-panel')

  await panel.getByTestId('metric-goal-period').selectOption('month')
  const monthRevenue = parseDisplayedAmount(await panel.getByTestId('metric-goal-current').innerText())
  assert.ok(monthRevenue >= 0 && monthRevenue < 720000, '季度累计指标应显示本月增量，而非季度累计值')
  await panel.getByTestId('metric-goal-target').fill('900000')
  await panel.getByTestId('metric-goal-save').click()
  await assertGoal(panel, formatAmount(monthRevenue), '900,000', `还差 ${formatAmount(900000 - monthRevenue)}`, `${Math.round(monthRevenue / 900000 * 100)}%`)

  await panel.getByTestId('metric-goal-period').selectOption('week')
  const weekRevenue = parseDisplayedAmount(await panel.getByTestId('metric-goal-current').innerText())
  await panel.getByTestId('metric-goal-target').fill('800000')
  await panel.getByTestId('metric-goal-save').click()
  await assertGoal(panel, formatAmount(weekRevenue), '800,000', `还差 ${formatAmount(800000 - weekRevenue)}`, `${Math.round(weekRevenue / 800000 * 100)}%`)

  await page.getByTestId('metric-detail-close').click()
  await openMetric(page, 'metric-cost-per-order')
  const costPanel = page.getByTestId('metric-goal-panel')
  await costPanel.getByTestId('metric-goal-period').selectOption('month')
  await costPanel.getByTestId('metric-goal-direction').selectOption('decrease')
  await costPanel.getByTestId('metric-goal-target').fill('10.4')
  await costPanel.getByTestId('metric-goal-save').click()
  await assertGoal(costPanel, '12.4', '10.4', '超过上限 2', null)
  assert.equal(await costPanel.getByTestId('metric-goal-completion').count(), 0, '降低型目标不显示完成百分比')
  await costPanel.getByTestId('metric-goal-target').fill('0')
  await costPanel.getByTestId('metric-goal-save').click()
  await assertGoal(costPanel, '12.4', '0', '超过上限 12.4', null)
  assert.equal(await costPanel.getByTestId('metric-goal-completion').count(), 0, '零目标不显示完成百分比')
  await costPanel.getByTestId('metric-goal-target').fill('10.4')
  await costPanel.getByTestId('metric-goal-save').click()

  await costPanel.getByTestId('metric-goal-period').selectOption('week')
  await costPanel.getByTestId('metric-goal-direction').selectOption('decrease')
  await costPanel.getByTestId('metric-goal-target').fill('11.4')
  await costPanel.getByTestId('metric-goal-save').click()
  await assertGoal(costPanel, '12.4', '11.4', '超过上限 1', null)
  await costPanel.getByTestId('metric-goal-period').selectOption('month')
  await assertInput(costPanel.getByTestId('metric-goal-target'), '10.4')
  await assertInput(costPanel.getByTestId('metric-goal-direction'), 'decrease')

  const storedGoals = await page.evaluate(() => JSON.parse(localStorage.getItem('metricdeck.metric-goals.v1') ?? '[]'))
  assert.equal(storedGoals.length, 4, '收入和成本的周/月目标均应独立保存')
  assert.ok(storedGoals.some(goal => goal.metricId === 'metric-revenue' && goal.period === 'week' && goal.target === 800000))
  assert.ok(storedGoals.some(goal => goal.metricId === 'metric-revenue' && goal.period === 'month' && goal.target === 900000))
  assert.ok(storedGoals.some(goal => goal.metricId === 'metric-cost-per-order' && goal.period === 'week' && goal.direction === 'decrease'))
  assert.ok(storedGoals.some(goal => goal.metricId === 'metric-cost-per-order' && goal.period === 'month' && goal.direction === 'decrease'))

  await page.reload()
  await page.getByTestId('scenario-revenue-example').click()
  const revenueCard = page.locator('[data-testid="kpi-ticker-card"]').filter({ hasText: '季度收入' })
  const revenueSummary = await revenueCard.getByTestId('kpi-goal-summary').innerText()
  assert.match(revenueSummary, new RegExp(escapeRegExp(`本周目标 800,000 $ · 还差 ${formatAmount(800000 - weekRevenue)} · ${Math.round(weekRevenue / 800000 * 100)}%`)))
  const costCard = page.locator('[data-testid="kpi-ticker-card"]').filter({ hasText: '每单成本' })
  assert.match(await costCard.getByTestId('kpi-goal-summary').innerText(), /本周目标 11.4 \$ \/ 单 · 超过上限 1/)
  await openMetric(page, 'metric-revenue')
  const revenuePanel = page.getByTestId('metric-goal-panel')
  await revenuePanel.getByTestId('metric-goal-period').selectOption('week')
  await assertInput(revenuePanel.getByTestId('metric-goal-target'), '800000')
  await revenuePanel.getByTestId('metric-goal-period').selectOption('month')
  await assertInput(revenuePanel.getByTestId('metric-goal-target'), '900000')
  await page.getByTestId('metric-detail-close').click()

  await page.getByTestId('edit-mode-toggle').click()
  await page.locator('[aria-label="Replace chart"]').first().selectOption('goal')
  const goalCard = page.getByTestId('metric-goal-card')
  await goalCard.waitFor({ state: 'visible' })
  assert.match(await goalCard.innerText(), /每单成本/)
  assert.match(await goalCard.innerText(), /超过上限 2/)
  assert.match(await goalCard.innerText(), /900,000/)

  await page.getByTestId('open-studio-btn').click()
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('export-html-btn').click()
  ])
  await download.saveAs(exportPath)
  const html = await readFile(exportPath, 'utf8')
  assert.match(html, /lang="zh-CN"/)
  assert.match(html, /每单成本/)
  assert.match(html, /越低越好/)
  assert.match(html, /超过上限 2/)
  assert.match(html, /12\.4/)
  assert.match(html, /10\.4/)
  assert.ok(html.includes(formatAmount(weekRevenue)), '导出 HTML 应保留导出时的收入周期增量')
  assert.match(html, /季度收入/)

  const exportedPage = await context.newPage()
  await exportedPage.goto(pathToFileURL(exportPath).href)
  const exportedGoals = exportedPage.locator('.goal-snapshot')
  await exportedGoals.waitFor({ state: 'visible' })
  const exportedGoalText = await exportedGoals.innerText()
  assert.match(exportedGoalText, /每单成本/)
  assert.match(exportedGoalText, /越低越好/)
  assert.match(exportedGoalText, /超过上限 2/)
  assert.match(exportedGoalText, /季度收入/)
  assert.ok(exportedGoalText.includes(`${formatAmount(weekRevenue)} $`), '导出页面应展示收入周增量')
  assert.ok(exportedGoalText.includes(`还差 ${formatAmount(800000 - weekRevenue)} $`), '导出页面应展示收入目标差距')

  console.log(`HTML 目标卡片：${exportedGoalText.replaceAll('\n', ' · ')}`)
  console.log('指标目标冒烟验证通过：收入增长、成本降低、周/月切换、刷新保存、仪表盘卡片与离线 HTML 导出均正常。')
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

async function openMetric(page, metricId) {
  await page.getByTestId(`metric-detail-open-${metricId}`).click()
  await page.getByTestId('metric-goal-panel').waitFor({ state: 'visible' })
}

async function assertGoal(panel, current, target, gap, completion) {
  assert.match(await panel.getByTestId('metric-goal-current').innerText(), new RegExp(current.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(await panel.getByTestId('metric-goal-target-value').innerText(), new RegExp(target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(await panel.getByTestId('metric-goal-gap').innerText(), new RegExp(gap.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  if (completion !== null) assert.match(await panel.getByTestId('metric-goal-completion').innerText(), new RegExp(completion))
}

async function assertInput(locator, value) {
  assert.equal(await locator.inputValue(), value)
}

function parseDisplayedAmount(text) {
  const value = Number(text.replaceAll(',', '').match(/-?\d+(?:\.\d+)?/)?.[0])
  assert.ok(Number.isFinite(value), `无法读取指标数值：${text}`)
  return value
}

function formatAmount(value) {
  return value.toLocaleString('zh-CN', { maximumFractionDigits: 2 })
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
