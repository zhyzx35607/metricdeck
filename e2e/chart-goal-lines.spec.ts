import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { cloneScenarioDataset } from '../src/data/presets'

test('命名趋势目标线显示达标差距、刷新恢复并导出图片', async ({ page }, testInfo) => {
  test.setTimeout(180_000)
  const dataset = cloneScenarioDataset('finance')
  dataset.trend.points = dataset.trend.points.map((point, index) => ({
    ...point,
    timestamp: `2026-12-${String(index + 1).padStart(2, '0')}`
  }))
  // 用预设订单观测值设置低 90 的目标；卡片须使用趋势值而非 KPI 快照。
  const latestValue = dataset.trend.points.at(-1)!.primary
  const target = latestValue - 90
  const name = '订单速率目标'
  await page.addInitScript(({ storageKey, initialDataset }) => {
    if (localStorage.getItem(storageKey) === null) {
      localStorage.setItem(storageKey, JSON.stringify(initialDataset))
    }
    const createObjectURL = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (object: Blob | MediaSource) => {
      if (object instanceof Blob && object.type.startsWith('image/svg+xml')) {
        void object.text().then(svg => { (window as Window & { __trendGoalSvg?: string }).__trendGoalSvg = svg })
      }
      return createObjectURL(object)
    }
  }, { storageKey: 'metricdeck.business-event-dashboard.v1', initialDataset: dataset })

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const chart = page.getByTestId('spark-trend-chart')
  const settings = page.getByTestId('trend-goal-settings')
  await expect(chart).toBeVisible()
  await expect(settings).toBeVisible()

  await page.getByTestId('trend-goal-series').selectOption('primary')
  await page.getByTestId('trend-goal-direction').selectOption('higher')
  await page.getByTestId('trend-goal-name').fill(name)
  await page.getByTestId('trend-goal-value').fill(String(target))
  await page.getByTestId('trend-goal-save').click()

  const goalLine = chart.getByTestId('trend-goal-line')
  const status = page.getByTestId('trend-goal-status')
  await expect(goalLine).toBeVisible()
  await expect(goalLine).toHaveAttribute('data-target-value', String(target))
  await expect(goalLine).toContainText(name)
  await expect(status).toContainText('达标')
  await expect(status).toContainText('90')
  const cardGoal = page.locator('[data-metric-id="metric-0"]').getByTestId('kpi-trend-goal-summary')
  await expect(cardGoal).toContainText(name)
  await expect(cardGoal).toContainText(`最新有效值 ${latestValue.toLocaleString('zh-CN', { maximumFractionDigits: 2 })}`)
  await expect(cardGoal).toContainText('超过目标 90')
  await expect(page.locator('[data-metric-id="metric-2"]').getByTestId('kpi-trend-goal-summary')).toHaveCount(0)

  await expect.poll(() => page.evaluate(() => {
    const saved = localStorage.getItem('metricdeck.business-event-dashboard.v1')
    if (!saved) return null
    return JSON.parse(saved).trend?.goalLine ?? null
  })).toEqual({ value: target, series: 'primary', direction: 'higher', name })

  await page.getByTestId('scenario-smart-campus').click()
  await expect(chart.getByTestId('trend-goal-line')).toHaveCount(0)
  await expect(page.getByTestId('scenario-finance')).toBeVisible()
  await page.getByTestId('scenario-finance').click()
  await expect(page.getByTestId('trend-goal-value')).toHaveValue(String(target))
  await expect(page.getByTestId('trend-goal-name')).toHaveValue(name)
  await expect(chart.getByTestId('trend-goal-line')).toHaveAttribute('data-target-value', String(target))
  await expect(page.getByTestId('trend-goal-status')).toContainText('达标')
  await expect(page.getByTestId('trend-goal-status')).toContainText('90')

  await page.reload()
  const restoredChart = page.getByTestId('spark-trend-chart')
  await expect(page.getByTestId('trend-goal-settings')).toBeVisible()
  await expect(page.getByTestId('trend-goal-series')).toHaveValue('primary')
  await expect(page.getByTestId('trend-goal-direction')).toHaveValue('higher')
  await expect(page.getByTestId('trend-goal-value')).toHaveValue(String(target))
  await expect(page.getByTestId('trend-goal-name')).toHaveValue(name)
  await expect(restoredChart.getByTestId('trend-goal-line')).toHaveAttribute('data-target-value', String(target))
  await expect(page.getByTestId('trend-goal-status')).toContainText('达标')
  await expect(page.getByTestId('trend-goal-status')).toContainText('90')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    restoredChart.getByTestId('trend-image-download').click()
  ])
  expect(download.suggestedFilename()).toMatch(/\.png$/)
  await expect.poll(() => page.evaluate(() => (window as Window & { __trendGoalSvg?: string }).__trendGoalSvg ?? '')).toContain(name)
  const exportedSvg = await page.evaluate(() => (window as Window & { __trendGoalSvg?: string }).__trendGoalSvg ?? '')
  expect(exportedSvg).toContain('data-testid="trend-goal-line"')
  const imagePath = testInfo.outputPath(download.suggestedFilename())
  await download.saveAs(imagePath)
  const png = await readFile(imagePath)
  expect(png.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  expect(png.byteLength).toBeGreaterThan(1000)

  await page.getByTestId('threshold-config-toggle').click()
  await page.getByTestId('threshold-upper-metric-2').fill('0')
  await page.getByTestId('metric-alert-item-metric-2').click()
  await expect(restoredChart).toContainText('风险覆盖率趋势')
  await expect(restoredChart.getByTestId('trend-goal-line')).toHaveCount(0)
  await expect(restoredChart.getByTestId('trend-goal-settings')).toHaveCount(0)
  await expect(cardGoal).toContainText(name)
  await page.getByTestId('threshold-config-toggle').click()
  await restoredChart.getByTestId('trend-reset-focus').click()
  await expect(restoredChart.getByTestId('trend-goal-line')).toContainText(name)
  await expect(restoredChart.getByTestId('trend-goal-value')).toHaveValue(String(target))
})
