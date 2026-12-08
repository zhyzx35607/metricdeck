import { test, expect } from '@playwright/test'

test('scorecard and dashboard summary update when a seeded metric crosses and clears its threshold', async ({ page }) => {
  await page.goto('/')

  const card = page.getByTestId('kpi-ticker-card').filter({ hasText: '园区空间利用率' })
  const value = Number(await card.getByTestId('kpi-display-value').innerText())
  const warning = page.getByLabel('园区空间利用率 预警阈值')
  const critical = page.getByLabel('园区空间利用率 严重阈值')
  const status = page.getByTestId('metric-status-kpi-occupancy')
  const summary = page.getByTestId('metric-alert-summary')

  await expect(status).toHaveText('正常')
  await page.getByTestId('threshold-config-toggle').click()
  await warning.fill(String(Number((value - 1).toFixed(1))))
  await expect(status).toHaveText('警告')
  await expect(summary).toContainText('1 项指标')
  await expect(summary).toContainText('预警')

  await critical.fill(String(Number((value + 2).toFixed(1))))
  await warning.fill(String(Number((value + 1).toFixed(1))))
  await expect(status).toHaveText('正常')
  await expect(summary).toContainText('所有指标状态正常')
})
