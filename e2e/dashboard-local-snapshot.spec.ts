import { expect, test } from '@playwright/test'
import type { DashboardDataset } from '../src/types/dashboard'

test('本地快照跨刷新保留真实指标，并比较后续变化', async ({ page }) => {
  test.setTimeout(120_000)
  await page.goto('/')
  const storageKey = 'metricdeck:dashboard-snapshots:v1:revenue-example'
  await page.evaluate(key => localStorage.removeItem(key), storageKey)
  await page.getByTestId('scenario-revenue-example').click()
  await expect(page.locator('.deck-main-title')).toHaveText('Northstar 收入与成本目标')

  await page.getByTestId('dashboard-local-snapshot-save').click()
  const snapshotDialog = page.getByTestId('local-snapshot-dialog')
  await expect(snapshotDialog).toBeVisible()
  await expect(page.getByTestId('local-snapshot-empty')).toContainText('首次本地存档')
  await expect.poll(() => page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]').length, storageKey)).toBe(1)

  await page.reload()
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('dashboard-local-snapshot-open').click()
  await expect(page.getByTestId('local-snapshot-empty')).toContainText('首次本地存档')
  const persisted = await page.evaluate(key => JSON.parse(localStorage.getItem(key) ?? '[]'), storageKey)
  expect(persisted[0].metrics.find((metric: { id: string }) => metric.id === 'metric-revenue')?.value).toBe(720000)
  await page.getByRole('button', { name: '关闭本地快照对比' }).click()

  await page.getByTestId('open-studio-btn').click()
  const editor = page.getByTestId('json-editor-textarea')
  const dataset = JSON.parse(await editor.inputValue()) as DashboardDataset
  const revenue = dataset.kpis.find(metric => metric.id === 'metric-revenue')
  const latestObservation = revenue?.observations?.at(-1)
  expect(latestObservation?.value).toBe(720000)
  latestObservation!.value = 800000
  revenue!.value = 800000
  await editor.fill(JSON.stringify(dataset, null, 2))
  await page.getByTestId('apply-json-btn').click()

  await page.getByTestId('dashboard-local-snapshot-save').click()
  await expect(page.getByTestId('local-snapshot-status')).toContainText('已显示最近两次存档的指标对比。')
  const revenueRow = page.locator('.local-snapshot-table tbody tr').filter({ has: page.getByRole('rowheader', { name: '季度收入' }) })
  await expect(revenueRow.locator('td').nth(0)).toHaveText('800,000 $')
  await expect(revenueRow.locator('td').nth(1)).toHaveText('720,000 $')
  await expect(revenueRow.locator('td').nth(2)).toHaveText('+80,000 $')
  await expect(revenueRow.locator('.local-snapshot-status-pill')).toHaveText('上升')

  await page.reload()
  await expect(page.getByTestId('local-snapshot-dialog')).toBeVisible()
  await expect(page.locator('.local-snapshot-table tbody tr').filter({
    has: page.getByRole('rowheader', { name: '季度收入' })
  }).locator('td').nth(2)).toHaveText('+80,000 $')
})
