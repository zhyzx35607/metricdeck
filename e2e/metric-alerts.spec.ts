import { test, expect } from '@playwright/test'

async function openThresholdSettings(page: import('@playwright/test').Page) {
  const details = page.locator('details.threshold-details')
  const toggle = page.locator('details.threshold-details > summary')
  await expect(toggle).toBeVisible()
  if (!(await details.evaluate(element => (element as HTMLDetailsElement).open))) await toggle.click()
  await expect(page.getByRole('region', { name: '指标阈值设置' })).toBeVisible()
}

async function closeThresholdSettings(page: import('@playwright/test').Page) {
  const details = page.locator('details.threshold-details')
  const toggle = page.locator('details.threshold-details > summary')
  if (await details.evaluate(element => (element as HTMLDetailsElement).open)) await toggle.click()
  await expect(page.getByRole('region', { name: '指标阈值设置' })).toBeHidden()
}

test('计分卡与仪表盘摘要会随指标上下限告警变化', async ({ page }) => {
  await page.goto('/')

  const card = page.getByTestId('kpi-ticker-card').filter({ hasText: '园区空间利用率' })
  const value = Number(await card.getByTestId('kpi-display-value').innerText())
  const lower = page.getByTestId('threshold-lower-kpi-occupancy')
  const upper = page.getByTestId('threshold-upper-kpi-occupancy')
  const status = page.getByTestId('metric-status-kpi-occupancy')
  const summary = page.getByTestId('metric-alert-summary')

  await expect(status).toHaveText('正常')
  await openThresholdSettings(page)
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

  await openThresholdSettings(page)
  await warning.fill(String(Number((value - 1).toFixed(1))))
  await expect(status).toHaveText('警告')
  await expect(summary).toContainText('预警')

  await critical.fill(String(Number((value + 2).toFixed(1))))
  await warning.fill(String(Number((value + 1).toFixed(1))))
  await expect(status).toHaveText('正常')
  await expect(summary).toContainText('所有指标状态正常')
})

test('收入阈值支持边界判断、按日期查看上下限触发、删除及保存后重开', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'))
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()
  await openThresholdSettings(page)

  const lower = page.getByTestId('threshold-lower-metric-revenue')
  const upper = page.getByTestId('threshold-upper-metric-revenue')
  const alertItem = page.getByTestId('metric-alert-item-metric-revenue')
  const chartRegion = page.getByTestId('metric-alert-chart-region')
  const triggerPoints = page.getByTestId(/^threshold-trigger-metric-revenue-/)
  const triggeredPoint = triggerPoints.last()
  const latestRevenueDate = '2026-12-14'
  const latestTriggerPoints = page.locator(`[data-testid^="threshold-trigger-metric-revenue-"][aria-label^="${latestRevenueDate}"]`)
  const revenueRuleType = page.getByLabel('季度收入 阈值规则')
  const legacyWarning = page.getByTestId('threshold-warning-metric-revenue')
  const upperTriggerDescription = new RegExp(`${latestRevenueDate}.*720,000.*710,000`)

  // Legacy warning/critical numeric rules still produce dated trend markers.
  await legacyWarning.fill('710000')
  await expect(alertItem).toContainText('720,000')
  await expect(page.getByTestId('metric-alert-date-metric-revenue')).toHaveText(latestRevenueDate)
  await expect(page.getByTestId('metric-alert-observation-value-metric-revenue')).toContainText('720,000')
  await expect(alertItem).toContainText(latestRevenueDate)
  await alertItem.click()
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(triggeredPoint).toBeVisible()
  await expect(triggeredPoint).toHaveAttribute('aria-label', upperTriggerDescription)

  // Switching rule types drops fields that do not belong to the new type.
  await revenueRuleType.selectOption('missing-data')
  await expect(page.getByTestId('threshold-warning-metric-revenue')).toHaveValue('1')
  await page.waitForFunction(() => {
    const saved = localStorage.getItem('metricdeck.business-event-dashboard.v1')
    if (!saved) return false
    const rule = (JSON.parse(saved) as { metricThresholds?: Array<Record<string, unknown>> }).metricThresholds?.find(item => item.metricId === 'metric-revenue')
    return rule?.type === 'missing-data' && rule.lowerBound === undefined && rule.upperBound === undefined && rule.warning === undefined && rule.critical === undefined
  })
  await revenueRuleType.selectOption('numeric')
  await expect(page.getByTestId('threshold-lower-metric-revenue')).toHaveValue('')
  await expect(page.getByTestId('threshold-upper-metric-revenue')).toHaveValue('')
  await expect(legacyWarning).toHaveCount(0)
  await expect(page.getByTestId('threshold-critical-metric-revenue')).toHaveCount(0)
  await page.waitForFunction(() => {
    const saved = localStorage.getItem('metricdeck.business-event-dashboard.v1')
    if (!saved) return false
    const rule = (JSON.parse(saved) as { metricThresholds?: Array<Record<string, unknown>> }).metricThresholds?.find(item => item.metricId === 'metric-revenue')
    return rule?.type === 'numeric' && rule.lowerBound === undefined && rule.upperBound === undefined && rule.warning === undefined && rule.critical === undefined
  })

  await lower.fill('720000')
  await expect(alertItem).toHaveCount(0)
  await expect(chartRegion).toHaveAttribute('data-state', 'healthy')
  await expect(latestTriggerPoints).toHaveCount(0)
  await expect(triggerPoints).not.toHaveCount(0)

  await lower.fill('700000')
  await upper.fill('710000')
  await expect(alertItem).toContainText('720,000')
  await expect(alertItem).toContainText('710,000')
  await expect(alertItem).toContainText('高于上限')
  await alertItem.click()
  await expect(page.getByTestId('spark-trend-chart')).toContainText('季度收入')
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(triggeredPoint).toBeVisible()
  await expect(triggeredPoint).toHaveAttribute('aria-label', upperTriggerDescription)

  await openThresholdSettings(page)
  await lower.fill('')
  await upper.fill('')
  await expect(lower).toHaveCount(0)
  await page.getByTestId('threshold-add-metric-revenue').click()
  await expect(lower).toHaveValue('')
  await lower.fill('720000')
  await expect(alertItem).toHaveCount(0)
  await expect(latestTriggerPoints).toHaveCount(0)
  await lower.fill('730000')
  await expect(alertItem).toContainText('低于下限')
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(triggeredPoint).toBeVisible()
  await expect(triggeredPoint).toHaveAttribute('aria-label', new RegExp(`${latestRevenueDate}.*720,000.*730,000`))

  await page.getByTestId('threshold-delete-metric-revenue').click()
  await expect(lower).toHaveCount(0)
  await expect(upper).toHaveCount(0)
  await expect(alertItem).toHaveCount(0)
  await expect(chartRegion).toHaveAttribute('data-state', 'healthy')
  await expect(triggerPoints).toHaveCount(0)

  await page.getByTestId('threshold-add-metric-revenue').click()
  await expect(lower).toHaveValue('')
  await expect(upper).toHaveValue('')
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
  await openThresholdSettings(page)
  await expect(lower).toHaveValue('700000')
  await expect(upper).toHaveValue('710000')
  await closeThresholdSettings(page)

  await alertItem.click()
  await expect(page.getByTestId('spark-trend-chart')).toContainText('季度收入')
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(triggeredPoint).toBeVisible()
  await expect(triggeredPoint).toHaveAttribute('aria-label', upperTriggerDescription)

  await openThresholdSettings(page)
  await lower.fill('')
  await upper.fill('')
  await expect(alertItem).toHaveCount(0)
  await expect(chartRegion).toHaveAttribute('data-state', 'healthy')
  await expect(triggerPoints).toHaveCount(0)
  await expect(page.getByTestId('metric-alert-summary')).toContainText('所有指标状态正常')
})

test('日期筛选和重置会同步更新指标卡、异常摘要和趋势越界标记', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-14T12:00:00Z'))
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()
  await openThresholdSettings(page)
  const deleteRule = page.getByTestId(/^threshold-delete-/)
  while (await deleteRule.count()) await deleteRule.first().click()
  await page.getByTestId('threshold-add-metric-revenue').click()
  await page.getByTestId('threshold-upper-metric-revenue').fill('400000')
  await closeThresholdSettings(page)

  const alertItem = page.getByTestId('metric-alert-item-metric-revenue')
  const status = page.getByTestId('metric-status-metric-revenue')
  const summary = page.getByTestId('metric-alert-summary')
  const value = page.locator('[data-testid="kpi-ticker-card"][data-metric-id="metric-revenue"]').getByTestId('kpi-display-value')
  const chartRegion = page.getByTestId('metric-alert-chart-region')
  const triggerPoints = page.getByTestId(/^threshold-trigger-metric-revenue-/)
  await expect(status).toHaveText('警告')
  await alertItem.click()
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(triggerPoints.last()).toBeVisible()

  await page.getByTestId('derived-date-start').fill('2026-10-01')
  await page.getByTestId('derived-date-end').fill('2026-10-31')
  await expect(value).toContainText('280,000')
  await expect(status).toHaveText('正常')
  await expect(alertItem).toHaveCount(0)
  await expect(summary).toContainText('所有指标状态正常')
  await expect(chartRegion).toHaveAttribute('data-state', 'healthy')
  await expect(triggerPoints).toHaveCount(0)

  await page.getByTestId('derived-date-clear').click()
  await expect(value).toContainText('720,000')
  await expect(status).toHaveText('警告')
  await expect(alertItem).toContainText('高于上限')
  await expect(page.getByTestId('metric-alert-date-metric-revenue')).toHaveText('2026-12-14')
  await expect(page.getByTestId('metric-alert-observation-value-metric-revenue')).toContainText('720,000')
  await expect(chartRegion).toHaveAttribute('data-state', 'warning')
  await expect(triggerPoints.last()).toBeVisible()
  await expect(triggerPoints.last()).toHaveAttribute('aria-label', /2026-12-14.*720,000.*400,000/)
})
