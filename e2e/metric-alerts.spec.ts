import { test, expect } from '@playwright/test'

test('scorecard and dashboard summary update when a seeded metric crosses and clears its threshold', async ({ page }) => {
  await page.goto('/')

  const card = page.getByTestId('kpi-ticker-card').filter({ hasText: 'Active Spatial Utilization' })
  const value = Number(await card.getByTestId('kpi-display-value').innerText())
  const warning = page.getByLabel('Active Spatial Utilization warning threshold')
  const critical = page.getByLabel('Active Spatial Utilization critical threshold')
  const status = page.getByTestId('metric-status-kpi-occupancy')
  const summary = page.getByTestId('metric-alert-summary')

  await expect(status).toHaveText('HEALTHY')
  await page.getByTestId('threshold-config-toggle').click()
  await warning.fill(String(Number((value - 1).toFixed(1))))
  await expect(status).toHaveText('WARNING')
  await expect(summary).toContainText('1 metric')
  await expect(summary).toContainText('WARNING')

  await critical.fill(String(Number((value + 2).toFixed(1))))
  await warning.fill(String(Number((value + 1).toFixed(1))))
  await expect(status).toHaveText('HEALTHY')
  await expect(summary).toContainText('All metrics healthy')
})
