import { test, expect } from '@playwright/test'

test('计分卡与仪表盘摘要会随指标上下限告警变化', async ({ page }) => {
  await page.goto('/')

  const card = page.getByTestId('kpi-ticker-card').filter({ hasText: '园区空间利用率' })
  const value = Number(await card.getByTestId('kpi-display-value').innerText())
  const lower = page.getByTestId('threshold-lower-kpi-occupancy')
  const upper = page.getByTestId('threshold-upper-kpi-occupancy')
  const status = page.getByTestId('metric-status-kpi-occupancy')
  const summary = page.getByTestId('metric-alert-summary')

  await expect(status).toHaveText('正常')
  await page.getByTestId('threshold-config-toggle').click()
  await upper.fill(String(Number((value - 1).toFixed(1))))
  await expect(status).toHaveText('警告')
  await expect(summary).toContainText('1 项指标')
  await expect(summary).toContainText('高于上限')

  await lower.fill(String(Number((value - 1).toFixed(1))))
  await upper.fill(String(Number((value + 1).toFixed(1))))
  await expect(status).toHaveText('正常')
  await expect(summary).toContainText('所有指标状态正常')
})

test('旧版数值预警与严重阈值仍可独立配置', async ({ page }) => {
  await page.goto('/')

  const card = page.getByTestId('kpi-ticker-card').filter({ hasText: '园区空间利用率' })
  const value = Number(await card.getByTestId('kpi-display-value').innerText())
  const warning = page.getByTestId('threshold-warning-kpi-occupancy')
  const critical = page.getByTestId('threshold-critical-kpi-occupancy')
  const status = page.getByTestId('metric-status-kpi-occupancy')
  const summary = page.getByTestId('metric-alert-summary')

  await page.getByTestId('threshold-config-toggle').click()
  await warning.fill(String(Number((value - 1).toFixed(1))))
  await expect(status).toHaveText('警告')
  await expect(summary).toContainText('预警')

  await critical.fill(String(Number((value + 2).toFixed(1))))
  await warning.fill(String(Number((value + 1).toFixed(1))))
  await expect(status).toHaveText('正常')
  await expect(summary).toContainText('所有指标状态正常')
})

test('收入阈值会显示当前触发值、越界趋势点，并可从异常摘要跳转趋势', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('threshold-config-toggle').click()

  const lower = page.getByTestId('threshold-lower-metric-revenue')
  const upper = page.getByTestId('threshold-upper-metric-revenue')
  await lower.fill('700000')
  await upper.fill('710000')

  const alertItem = page.getByTestId('metric-alert-item-metric-revenue')
  await expect(alertItem).toContainText('720,000')
  await expect(alertItem).toContainText('710,000')
  await expect(alertItem).toContainText('高于上限')

  await page.waitForFunction(() => {
    const saved = localStorage.getItem('metricdeck.business-event-dashboard.v1')
    if (!saved) return false
    const dashboard = JSON.parse(saved) as { metricThresholds?: Array<{ metricId: string; lowerBound?: number; upperBound?: number }> }
    const rule = dashboard.metricThresholds?.find(item => item.metricId === 'metric-revenue')
    return rule?.lowerBound === 700000 && rule.upperBound === 710000
  })
  await page.reload()

  await expect(page.getByTestId('metric-alert-item-metric-revenue')).toContainText('720,000')
  await page.getByTestId('threshold-config-toggle').click()
  await expect(page.getByTestId('threshold-lower-metric-revenue')).toHaveValue('700000')
  await expect(page.getByTestId('threshold-upper-metric-revenue')).toHaveValue('710000')

  await page.getByTestId('metric-alert-item-metric-revenue').click()
  await expect(page.getByTestId('spark-trend-chart')).toContainText('季度收入')
  const triggeredPoint = page.getByTestId('threshold-trigger-metric-revenue-7')
  await expect(triggeredPoint).toBeVisible()
  await expect(triggeredPoint).toContainText('720,000')
  await expect(triggeredPoint).toContainText('710,000')

  await page.getByTestId('threshold-lower-metric-revenue').fill('')
  await page.getByTestId('threshold-upper-metric-revenue').fill('')
  await expect(page.getByTestId('metric-alert-item-metric-revenue')).toHaveCount(0)
  await expect(page.getByTestId('metric-alert-summary')).toContainText('所有指标状态正常')
})
