import { resolve } from 'node:path'
import { expect, test } from '@playwright/test'

test('真实 CSV 看板可维护业务事件并在重开后继续编辑', async ({ page }) => {
  test.setTimeout(90_000)
  const pageErrors: string[] = []
  page.on('pageerror', error => pageErrors.push(error.message))

  await page.goto('/')
  await page.getByRole('button', { name: 'CSV 指标分析' }).click()
  await page.getByTestId('csv-file-input').setInputFiles(
    resolve(process.cwd(), 'public/examples/business-events-sales.csv')
  )
  await page.getByTestId('csv-date-column').selectOption('日期')
  await page.getByTestId('csv-measure-销售额').check()

  const editor = page.getByTestId('business-event-editor')
  await editor.getByTestId('event-add').click()
  await editor.getByTestId('event-title').fill('三天促销')
  await editor.getByTestId('event-start').fill('2026-12-03')
  await editor.getByTestId('event-end').fill('2026-12-05')
  await editor.getByTestId('event-description').fill('年末优惠活动上线。')
  await editor.locator('.event-metrics label').filter({ hasText: '销售额' }).locator('input').check()
  await editor.getByTestId('event-save').click()

  await editor.getByTestId('event-add').click()
  await editor.getByTestId('event-title').fill('版本发布')
  await editor.getByTestId('event-start').fill('2026-12-08')
  await editor.getByTestId('event-end').fill('2026-12-08')
  await editor.getByTestId('event-description').fill('经营看板发布新版本。')
  await editor.locator('.event-metrics label').filter({ hasText: '销售额' }).locator('input').check()
  await editor.getByTestId('event-save').click()

  await expect(editor.getByTestId('business-event-item')).toHaveCount(2)
  await expect(page.locator('.business-event-marker')).toHaveCount(2)

  await page.getByTestId('dashboard-view-open').click()
  const viewName = page.getByTestId('dashboard-view-name')
  await expect(viewName).toBeVisible()
  await viewName.fill('业务事件复盘')
  await page.getByTestId('dashboard-view-save').click()
  const savedView = page.locator('[data-testid^="dashboard-view-item-"]').filter({ hasText: '业务事件复盘' })
  await expect(savedView).toBeVisible()

  await page.reload()
  console.log('after reload url', page.url(), 'title', await page.title(), 'buttons', await page.getByRole('button').allTextContents())
  await page.screenshot({ path: '/tmp/business-events-after-reload.png' })
  await page.getByRole('button', { name: 'CSV 指标分析' }).click()
  await expect(page.getByTestId('csv-file-name')).toContainText('business-events-sales.csv')
  await page.getByTestId('dashboard-view-open').click()
  await expect(page.getByTestId('dashboard-view-name')).toBeVisible()
  await page.locator('[data-testid^="dashboard-view-item-"]').filter({ hasText: '业务事件复盘' }).locator('.saved-view-select').click()

  const restoredEditor = page.getByTestId('business-event-editor')
  const promotion = restoredEditor.getByTestId('business-event-item').filter({ hasText: '三天促销' })
  const release = restoredEditor.getByTestId('business-event-item').filter({ hasText: '版本发布' })
  await expect(promotion).toContainText('年末优惠活动上线。')
  await expect(release).toContainText('2026-12-08')
  await expect(page.locator('[data-testid^="view-card-chart-"] .business-event-marker')).toHaveCount(2)

  await promotion.getByRole('button', { name: '编辑' }).click()
  await restoredEditor.getByTestId('event-description').fill('年末优惠活动已结束，记录复盘结论。')
  await restoredEditor.getByTestId('event-save').click()
  await expect(promotion).toContainText('年末优惠活动已结束，记录复盘结论。')
  await release.getByRole('button', { name: '删除' }).click()
  await expect(release).toHaveCount(0)
  await expect(restoredEditor.getByTestId('business-event-item')).toHaveCount(1)

  await page.reload()
  await page.getByRole('button', { name: 'CSV 指标分析' }).click()
  await page.getByTestId('dashboard-view-open').click()
  await page.locator('[data-testid^="dashboard-view-item-"]').filter({ hasText: '业务事件复盘' }).locator('.saved-view-select').click()
  const persistedEditor = page.getByTestId('business-event-editor')
  await expect(persistedEditor.getByTestId('business-event-item')).toHaveCount(1)
  await expect(persistedEditor.getByTestId('business-event-item')).toContainText('年末优惠活动已结束，记录复盘结论。')
  await expect(page.locator('[data-testid^="view-card-chart-"] .business-event-marker')).toHaveCount(1)
  expect(pageErrors).toEqual([])
})
