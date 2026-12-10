import { test, expect } from '@playwright/test'

test('主仪表盘逐卡演示保留筛选，全屏浏览并退出恢复编辑状态', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-10T12:00:00Z') })
  await page.goto('/', { waitUntil: 'commit' })
  await page.getByTestId('scenario-revenue-example').click()

  await page.getByTestId('formula-builder-open').click()
  await page.getByTestId('formula-label').fill('会议客单价')
  await page.getByTestId('formula-metric-search').fill('季度收入')
  await page.getByTestId('formula-metric-metric-revenue').click()
  await page.getByTestId('formula-operator-divide').click()
  await page.getByTestId('formula-metric-search').fill('季度订单')
  await page.getByTestId('formula-metric-metric-orders').click()
  await page.getByTestId('formula-save').click()

  const startDate = page.getByTestId('derived-date-start')
  const endDate = page.getByTestId('derived-date-end')
  await startDate.fill('2026-10-01')
  await endDate.fill('2026-12-10')
  const originalTitle = await page.locator('.deck-main-title').innerText()
  const cards = page.locator('[data-testid="dashboard-cockpit"] [data-present-card]')
  const cardIds = await cards.evaluateAll(items => items.map(card =>
    card.getAttribute('data-card-id') ?? card.getAttribute('data-testid')
  ))
  const firstDerivedCardIndex = await cards.evaluateAll(items =>
    items.findIndex(card => card.classList.contains('derived-metric-card'))
  )
  expect(cardIds.length).toBeGreaterThan(1)
  expect(firstDerivedCardIndex).toBeGreaterThanOrEqual(0)

  await page.getByTestId('edit-mode-toggle').click()
  await expect(page.locator('.dashboard-grid')).toHaveClass(/editing/)
  await page.getByTestId('presentation-cards-enter').click()

  const dashboard = page.getByTestId('dashboard-cockpit')
  const scope = page.getByTestId('presentation-scope')
  const position = page.getByTestId('presentation-card-position')
  const expectOneCard = async () => {
    await expect.poll(() => cards.evaluateAll(items => items.filter(item => !item.hidden).length)).toBe(1)
    await expect(scope).toContainText('2026-10-01')
    await expect(scope).toContainText('2026-12-10')
    await expect.poll(() => page.locator('.topbar-controls, .topbar-center-pills, .layout-tools, .card-tools').evaluateAll(
      elements => elements.every(element => !element.checkVisibility())
    )).toBe(true)
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === document.documentElement)).toBe(true)
  }

  await expect(dashboard).toHaveClass(/is-presentation/)
  await expect(position).toHaveText(new RegExp(`^1 \/ ${cardIds.length}$`))
  await expectOneCard()
  const activeCard = page.locator('[data-present-card-active]')
  const firstCard = await activeCard.getAttribute('data-card-id') ?? await activeCard.getAttribute('data-testid')

  await page.keyboard.press('ArrowRight')
  await expect(position).toHaveText(new RegExp(`^2 \/ ${cardIds.length}$`))
  await expectOneCard()
  const secondCard = await activeCard.getAttribute('data-card-id') ?? await activeCard.getAttribute('data-testid')
  expect(secondCard).not.toBe(firstCard)

  await page.keyboard.press('ArrowLeft')
  await expect(position).toHaveText(new RegExp(`^1 \/ ${cardIds.length}$`))
  await expectOneCard()

  for (let index = 0; index < firstDerivedCardIndex; index += 1) {
    await page.keyboard.press('ArrowRight')
  }
  await expect(position).toHaveText(new RegExp(`^${firstDerivedCardIndex + 1} \/ ${cardIds.length}$`))
  await expectOneCard()
  const firstDerivedCard = cards.nth(firstDerivedCardIndex)
  await expect(firstDerivedCard).toHaveAttribute('data-present-card-active', '')
  await expect(firstDerivedCard.locator('.derived-metric-chart svg')).toBeVisible()

  await page.getByTestId('presentation-cards-exit').click()

  await expect(dashboard).not.toHaveClass(/is-presentation/)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  await expect(page.getByTestId('auto-scale-viewport')).not.toHaveClass(/is-fullscreen/)
  await expect(page.locator('.deck-main-title')).toHaveText(originalTitle)
  await expect(page.locator('.dashboard-grid')).toHaveClass(/editing/)
  await expect(page.locator('.layout-tools')).toBeVisible()
  await expect(startDate).toHaveValue('2026-10-01')
  await expect(endDate).toHaveValue('2026-12-10')
  expect(await cards.evaluateAll(items => items.map(card =>
    card.getAttribute('data-card-id') ?? card.getAttribute('data-testid')
  ))).toEqual(cardIds)
})
