import { test, expect } from '@playwright/test'
import { cloneScenarioDataset } from '../src/data/presets'

test('主仪表盘逐卡演示保留筛选，全屏浏览并退出恢复编辑状态', async ({ page }) => {
  test.setTimeout(180_000)
  await page.clock.install({ time: new Date('2026-12-10T12:00:00Z') })
  await page.goto('/', { waitUntil: 'domcontentloaded', timeout: 90_000 })
  const revenueScenario = page.getByTestId('scenario-revenue-example')
  await expect(revenueScenario).toBeVisible({ timeout: 90_000 })
  await revenueScenario.click()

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
    await expect(page.locator('.topbar-controls, .topbar-center-pills, .layout-tools, .card-tools')).toHaveCount(0)
    await expect(page.locator('.dashboard-grid')).not.toHaveClass(/editing/)
    await expect.poll(() => page.evaluate(() => document.fullscreenElement === document.documentElement)).toBe(true)
  }

  await expect(dashboard).toHaveClass(/\bis-presentation\b/)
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

  const autoplay = page.getByTestId('presentation-cards-autoplay')
  await expect(autoplay).toHaveAttribute('aria-pressed', 'false')
  await autoplay.click()
  await expect(autoplay).toHaveAttribute('aria-pressed', 'true')
  await page.clock.runFor(6000)
  await expect(position).toHaveText(new RegExp(`^2 \/ ${cardIds.length}$`))
  await autoplay.click()
  await expect(autoplay).toHaveAttribute('aria-pressed', 'false')
  await page.clock.runFor(12000)
  await expect(position).toHaveText(new RegExp(`^2 \/ ${cardIds.length}$`))
  await page.keyboard.press('ArrowLeft')
  await expect(position).toHaveText(new RegExp(`^1 \/ ${cardIds.length}$`))

  for (let index = 0; index < firstDerivedCardIndex; index += 1) {
    await page.keyboard.press('ArrowRight')
  }
  await expect(position).toHaveText(new RegExp(`^${firstDerivedCardIndex + 1} \/ ${cardIds.length}$`))
  await expectOneCard()
  const firstDerivedCard = cards.nth(firstDerivedCardIndex)
  await expect(firstDerivedCard).toHaveAttribute('data-present-card-active', '')
  await expect(firstDerivedCard.locator('.derived-metric-chart svg')).toBeVisible()

  await page.getByTestId('presentation-cards-exit').click()

  await expect(dashboard).not.toHaveClass(/\bis-presentation\b/)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  await expect(page.locator('.deck-main-title')).toHaveText(originalTitle)
  await expect(page.locator('.dashboard-grid')).toHaveClass(/editing/)
  await expect(page.locator('.layout-tools')).toBeVisible()
  await expect(startDate).toHaveValue('2026-10-01')
  await expect(endDate).toHaveValue('2026-12-10')
  expect(await cards.evaluateAll(items => items.map(card =>
    card.getAttribute('data-card-id') ?? card.getAttribute('data-testid')
  ))).toEqual(cardIds)
})

test('逐卡演示保留趋势图注释、业务事件和阈值异常', async ({ page }) => {
  const dataset = cloneScenarioDataset('smart-campus')
  dataset.kpis[0]!.value = 90
  dataset.trend.points = dataset.trend.points.map((point, index) => ({
    ...point,
    timestamp: `2026-12-${String(index + 1).padStart(2, '0')}`
  }))
  dataset.businessEvents = {
    hidden: false,
    events: [{
      id: 'presentation-release',
      title: '周会版本发布',
      startDate: '2026-12-03',
      endDate: '2026-12-05',
      color: '#34d399',
      description: '演示期间保留的业务事件。',
      metricIds: []
    }]
  }
  await page.addInitScript(({ storageKey, initialDataset }) => {
    localStorage.setItem(storageKey, JSON.stringify(initialDataset))
  }, { storageKey: 'metricdeck.business-event-dashboard.v1', initialDataset: dataset })
  await page.goto('/')

  const cards = page.locator('[data-testid="dashboard-cockpit"] [data-present-card]')
  const trendIndex = await cards.evaluateAll(items => items.findIndex(card => card.getAttribute('data-card') === 'trend'))
  expect(trendIndex).toBeGreaterThanOrEqual(0)
  await page.getByTestId('presentation-cards-enter').click()
  for (let index = 0; index < trendIndex; index += 1) {
    await page.keyboard.press('ArrowRight')
  }

  const trend = page.getByTestId('spark-trend-chart')
  await expect(trend).toBeVisible()
  await expect(trend.locator('.chart-annotations .annotation-tag')).toContainText('电网运维')
  await expect(trend.locator('.business-event-marker[data-start-date="2026-12-03"]')).toHaveCount(1)
  await expect(trend.getByTestId('trend-threshold-line')).toBeVisible()
  await expect(trend.getByTestId('metric-alert-chart-region')).toHaveAttribute('data-state', 'warning')
})
