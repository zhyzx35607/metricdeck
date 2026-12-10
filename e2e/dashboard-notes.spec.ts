import { expect, test } from '@playwright/test'

test('主仪表盘可在演示结束后保存会议备注并在重载后查看历史', async ({ page }) => {
  test.setTimeout(180_000)
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 })

  const dashboard = page.getByTestId('dashboard-cockpit')
  await expect(dashboard.locator('.dashboard-grid .chart-slot').first()).toBeVisible({ timeout: 90_000 })

  await page.getByTestId('presentation-enter').click()
  await expect(dashboard).toHaveClass(/is-presentation/)
  await page.getByTestId('presentation-exit').click()
  await expect(dashboard).not.toHaveClass(/is-presentation/)

  const notes = page.getByTestId('dashboard-notes')
  await expect(notes).toBeVisible()
  await expect(notes.getByTestId('dashboard-notes-editor')).toBeVisible()
  const conclusion = notes.getByTestId('dashboard-notes-conclusion')
  const owner = notes.getByTestId('dashboard-notes-owner')
  const actions = notes.getByTestId('dashboard-notes-actions')
  await expect(conclusion).toBeVisible()

  await conclusion.fill('本次复盘确认园区能耗已回落至目标区间。')
  await owner.fill('设施运营组')
  await actions.fill('下周复核峰值负载并更新调度阈值。')
  await notes.getByTestId('dashboard-notes-save').click()

  const history = notes.getByTestId('dashboard-notes-history')
  await expect(history.getByTestId('dashboard-note-history-item').first()).toContainText('本次复盘确认园区能耗已回落至目标区间。')
  await expect(history.getByTestId('dashboard-note-history-item').first()).toContainText('设施运营组')
  await expect(history.getByTestId('dashboard-note-history-item').first()).toContainText('下周复核峰值负载并更新调度阈值。')

  await page.reload()
  const restoredNotes = page.getByTestId('dashboard-notes')
  await restoredNotes.getByTestId('dashboard-notes-open-history').click()
  const restoredEntry = restoredNotes.getByTestId('dashboard-note-history-item').first()
  await expect(restoredEntry).toContainText('本次复盘确认园区能耗已回落至目标区间。')
  await expect(restoredEntry).toContainText('设施运营组')
  await expect(restoredEntry).toContainText('下周复核峰值负载并更新调度阈值。')
})
