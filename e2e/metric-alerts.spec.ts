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

test('收入阈值支持边界判断、按日期查看上下限触发、删除及保存后重开', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('threshold-config-toggle').click()

  const lower = page.getByTestId('threshold-lower-metric-revenue')
  const upper = page.getByTestId('threshold-upper-metric-revenue')
  const alertItem = page.getByTestId('metric-alert-item-metric-revenue')
  const triggerPoints = page.getByTestId(/^threshold-trigger-metric-revenue-/)
  const triggeredPoint = triggerPoints.last()
  const latestRevenueDate = new Date().toISOString().slice(0, 10)
  const upperTriggerDescription = new RegExp(`${latestRevenueDate}.*720,000.*710,000`)

  await upper.fill('720000')
  await expect(alertItem).toHaveCount(0)
  await expect(triggerPoints).toHaveCount(0)

  await upper.fill('710000')
  await expect(alertItem).toContainText('720,000')
  await expect(alertItem).toContainText('710,000')
  await expect(alertItem).toContainText('高于上限')
  await alertItem.click()
  await expect(page.getByTestId('spark-trend-chart')).toContainText('季度收入')
  await expect(triggeredPoint).toBeVisible()
  await expect(triggeredPoint).toHaveAttribute('aria-label', upperTriggerDescription)

  await upper.fill('')
  await lower.fill('720000')
  await expect(alertItem).toHaveCount(0)
  await expect(triggeredPoint).toHaveCount(0)
  await lower.fill('730000')
  await expect(alertItem).toContainText('低于下限')
  await expect(triggeredPoint).toBeVisible()
  await expect(triggeredPoint).toHaveAttribute('aria-label', new RegExp(`${latestRevenueDate}.*720,000.*730,000`))

  await page.getByTestId('threshold-delete-metric-revenue').click()
  await expect(lower).toHaveValue('')
  await expect(upper).toHaveValue('')
  await expect(alertItem).toHaveCount(0)
  await expect(triggerPoints).toHaveCount(0)

  await lower.fill('700000')
  await upper.fill('710000')

  await page.waitForFunction(() => {
    const saved = localStorage.getItem('metricdeck.business-event-dashboard.v1')
    if (!saved) return false
    const dashboard = JSON.parse(saved) as { metricThresholds?: Array<{ metricId: string; lowerBound?: number; upperBound?: number }> }
    const rule = dashboard.metricThresholds?.find(item => item.metricId === 'metric-revenue')
    return rule?.lowerBound === 700000 && rule.upperBound === 710000
  })
  await page.reload({ waitUntil: 'domcontentloaded' })

  await expect(alertItem).toContainText('720,000')
  await page.getByTestId('threshold-config-toggle').click()
  await expect(lower).toHaveValue('700000')
  await expect(upper).toHaveValue('710000')

  await alertItem.click()
  await expect(page.getByTestId('spark-trend-chart')).toContainText('季度收入')
  await expect(triggeredPoint).toBeVisible()
  await expect(triggeredPoint).toHaveAttribute('aria-label', upperTriggerDescription)

  await lower.fill('')
  await upper.fill('')
  await expect(alertItem).toHaveCount(0)
  await expect(triggerPoints).toHaveCount(0)
  await expect(page.getByTestId('metric-alert-summary')).toContainText('所有指标状态正常')
})
