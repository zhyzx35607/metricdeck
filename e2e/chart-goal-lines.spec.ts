import { expect, test } from '@playwright/test'
import { cloneScenarioDataset } from '../src/data/presets'

test('趋势目标线显示达标差距并在刷新后恢复', async ({ page }) => {
  const dataset = cloneScenarioDataset('smart-campus')
  dataset.trend.points = dataset.trend.points.map((point, index) => ({
    ...point,
    timestamp: `2026-12-${String(index + 1).padStart(2, '0')}`
  }))
  // 最后一个主序列值为 2690，设置 2600 的“越高越好”目标后应达标 90。
  const latestValue = dataset.trend.points.at(-1)!.primary
  const target = latestValue - 90
  await page.addInitScript(({ storageKey, initialDataset }) => {
    if (localStorage.getItem(storageKey) === null) {
      localStorage.setItem(storageKey, JSON.stringify(initialDataset))
    }
  }, { storageKey: 'metricdeck.business-event-dashboard.v1', initialDataset: dataset })

  await page.goto('/', { waitUntil: 'domcontentloaded' })
  const chart = page.getByTestId('spark-trend-chart')
  const settings = page.getByTestId('trend-goal-settings')
  await expect(chart).toBeVisible()
  await expect(settings).toBeVisible()

  await page.getByTestId('trend-goal-series').selectOption('primary')
  await page.getByTestId('trend-goal-direction').selectOption('higher')
  await page.getByTestId('trend-goal-value').fill(String(target))
  await page.getByTestId('trend-goal-save').click()

  const goalLine = chart.getByTestId('trend-goal-line')
  const status = page.getByTestId('trend-goal-status')
  await expect(goalLine).toBeVisible()
  await expect(goalLine).toHaveAttribute('data-target-value', String(target))
  await expect(status).toContainText('达标')
  await expect(status).toContainText('90')

  await expect.poll(() => page.evaluate(() => {
    const saved = localStorage.getItem('metricdeck.business-event-dashboard.v1')
    if (!saved) return null
    return JSON.parse(saved).trend?.goalLine ?? null
  })).toEqual({ value: target, series: 'primary', direction: 'higher' })

  await page.getByTestId('scenario-finance').click()
  await expect(chart.getByTestId('trend-goal-line')).toHaveCount(0)
  await expect(page.getByTestId('scenario-smart-campus')).toBeVisible()
  await page.getByTestId('scenario-smart-campus').click()
  await expect(page.getByTestId('trend-goal-value')).toHaveValue(String(target))
  await expect(chart.getByTestId('trend-goal-line')).toHaveAttribute('data-target-value', String(target))
  await expect(page.getByTestId('trend-goal-status')).toContainText('达标')
  await expect(page.getByTestId('trend-goal-status')).toContainText('90')

  await page.reload()
  const restoredChart = page.getByTestId('spark-trend-chart')
  await expect(page.getByTestId('trend-goal-settings')).toBeVisible()
  await expect(page.getByTestId('trend-goal-series')).toHaveValue('primary')
  await expect(page.getByTestId('trend-goal-direction')).toHaveValue('higher')
  await expect(page.getByTestId('trend-goal-value')).toHaveValue(String(target))
  await expect(restoredChart.getByTestId('trend-goal-line')).toHaveAttribute('data-target-value', String(target))
  await expect(page.getByTestId('trend-goal-status')).toContainText('达标')
  await expect(page.getByTestId('trend-goal-status')).toContainText('90')
})
