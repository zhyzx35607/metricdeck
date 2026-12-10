import { test, expect } from '@playwright/test'

test('首页演示可切换多个场景并退出恢复原仪表盘编辑状态', async ({ page }) => {
  await page.goto('/')

  const dashboard = page.getByTestId('dashboard-cockpit')
  const title = page.locator('.deck-main-title')
  const chartSlots = page.locator('.dashboard-grid .chart-slot')
  await expect(title).toBeVisible()
  await expect.poll(async () => chartSlots.evaluateAll(slots =>
    slots.filter(slot => slot.innerHTML.trim().length > 0).length
  )).toBeGreaterThanOrEqual(3)

  await page.getByTestId('scenario-ai-compute').click()
  const originalTitle = await title.innerText()
  const originalCards = await page.locator('.dashboard-grid [data-card-id]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-card-id'))
  )
  await page.getByTestId('edit-mode-toggle').click()
  await expect(page.locator('.dashboard-grid')).toHaveClass(/editing/)
  await expect(page.locator('.layout-tools')).toBeVisible()

  await page.getByTestId('presentation-enter').click()
  await expect(dashboard).toHaveClass(/is-presentation/)
  const scope = page.getByTestId('presentation-scope')
  const expectPresentedDashboard = async () => {
    await expect(title).toBeVisible()
    await expect(scope).toBeVisible()
    await expect(scope).toContainText('当前筛选范围')
    await expect(scope).not.toHaveText('当前筛选范围')
    await expect(page.locator('.topbar-controls, .topbar-center-pills, .layout-tools, .card-tools')).toBeHidden()
    await expect.poll(() => page.evaluate(() =>
      Boolean(document.fullscreenElement) || Boolean(document.querySelector('.stage-viewport.is-fullscreen'))
    )).toBe(true)
  }
  await expectPresentedDashboard()

  await page.getByTestId('presentation-next').click()
  const nextTitle = await title.innerText()
  expect(nextTitle).not.toBe(originalTitle)
  await expectPresentedDashboard()
  await page.keyboard.press('ArrowRight')
  const followingTitle = await title.innerText()
  expect(followingTitle).not.toBe(nextTitle)
  await expectPresentedDashboard()

  await page.getByTestId('presentation-prev').click()
  await expect(title).toHaveText(nextTitle)
  await expectPresentedDashboard()
  await page.keyboard.press('ArrowLeft')
  await expect(title).toHaveText(originalTitle)
  await expectPresentedDashboard()

  await page.getByTestId('presentation-exit').click()
  await expect(dashboard).not.toHaveClass(/is-presentation/)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  await expect(title).toHaveText(originalTitle)
  await expect(page.getByTestId('scenario-ai-compute')).toHaveClass(/is-active/)
  await expect(page.locator('.dashboard-grid')).toHaveClass(/editing/)
  await expect(page.locator('.layout-tools')).toBeVisible()
  expect(await page.locator('.dashboard-grid [data-card-id]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-card-id'))
  )).toEqual(originalCards)
})
