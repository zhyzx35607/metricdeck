import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'

test('enters dashboard display mode and returns with Escape', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(resolve(process.cwd(), 'public/examples/subscription-metrics.csv'))
  await page.getByTestId('csv-date-column').selectOption('date')
  for (const measure of ['new_subscriptions', 'monthly_revenue', 'active_subscribers']) {
    await page.getByTestId(`csv-measure-${measure}`).check()
  }
  await page.getByTestId('csv-period').selectOption('90')
  await page.getByTestId('dashboard-view-open').click()

  const dashboard = page.getByTestId('dashboard-views')
  await expect(dashboard.getByTestId('view-card-kpi-monthly_revenue')).toBeVisible()
  await expect(dashboard.getByTestId('view-card-chart-monthly_revenue')).toBeVisible()

  await page.getByTestId('dashboard-view-name').fill('季度增长 · 90天')
  await page.getByTestId('dashboard-view-save').click()

  const renameActiveView = async (name: string) => {
    const activeView = dashboard.locator('.saved-view.active')
    await activeView.getByRole('button', { name: /^重命名 / }).click()
    await activeView.locator('.rename-form input').fill(name)
    await activeView.getByRole('button', { name: '保存名称' }).click()
    await expect(activeView.locator('.saved-view-select span')).toHaveText(name)
  }

  const duplicateActiveView = async () => {
    await dashboard.locator('.saved-view.active').getByRole('button', { name: /^复制 / }).click()
  }

  await duplicateActiveView()
  await renameActiveView('近月运营 · 30天')
  await page.getByTestId('dashboard-view-open').click()
  await page.getByTestId('csv-period').selectOption('30')
  await page.getByTestId('dashboard-view-open').click()
  await expect(dashboard.locator('.view-summary')).toContainText('最近 30 天')

  await duplicateActiveView()
  await renameActiveView('周度表现 · 7天')
  await page.getByTestId('dashboard-view-open').click()
  await page.getByTestId('csv-period').selectOption('7')
  await page.getByTestId('dashboard-view-open').click()
  await expect(dashboard.locator('.view-summary')).toContainText('最近 7 天')

  const viewOrder = [
    { name: '周度表现 · 7天', period: 7 },
    { name: '近月运营 · 30天', period: 30 },
    { name: '季度增长 · 90天', period: 90 }
  ]
  await expect(dashboard.locator('.saved-view')).toHaveCount(viewOrder.length)
  for (const view of viewOrder) {
    await expect(dashboard.locator('.saved-view-select').filter({ hasText: view.name })).toBeVisible()
  }
  await expect(dashboard.locator('.saved-view-select[aria-pressed="true"]')).toContainText(viewOrder[0].name)
  await expect(dashboard.locator('.views-heading h2')).toHaveText(viewOrder[0].name)

  const cardOrder = await dashboard.locator('[data-drag-card]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-drag-card'))
  )
  const savedViews = await page.evaluate(() => localStorage.getItem('metricdeck.dashboard-views.v1'))
  const initialFilterSummary = await dashboard.locator('.view-summary').innerText()

  await dashboard.getByTestId('dashboard-display-enter').click()
  await expect(dashboard).toHaveClass(/is-display-mode/)
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  await expect(page.locator('.scorecards-header')).toBeHidden()
  await expect(dashboard.locator('.view-manager, .views-heading .view-actions')).toBeHidden()
  await expect(dashboard.getByTestId('dashboard-display-exit')).toBeVisible()
  await expect(dashboard.getByTestId('dashboard-display-previous')).toHaveAccessibleName('上一个仪表盘')
  await expect(dashboard.getByTestId('dashboard-display-next')).toHaveAccessibleName('下一个仪表盘')

  const expectPresentedView = async (index: number) => {
    const view = viewOrder[index]
    await expect(dashboard.locator('.views-heading h2')).toHaveText(view.name)
    await expect(dashboard.locator('.view-summary')).toContainText(`最近 ${view.period} 天`)
    for (const measure of ['new_subscriptions', 'monthly_revenue', 'active_subscribers']) {
      await expect(dashboard.getByTestId(`view-card-chart-${measure}`)).toBeVisible()
    }
  }

  await dashboard.getByTestId('dashboard-display-next').click()
  await expectPresentedView(1)
  await page.keyboard.press('ArrowRight')
  await expectPresentedView(2)
  await dashboard.getByTestId('dashboard-display-next').click()
  await expectPresentedView(0)
  await dashboard.getByTestId('dashboard-display-previous').click()
  await expectPresentedView(2)
  await page.keyboard.press('ArrowLeft')
  await expectPresentedView(1)
  await dashboard.getByTestId('dashboard-display-exit').click()
  await expect(dashboard).not.toHaveClass(/is-display-mode/)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  await expect(dashboard.locator('.saved-view-select[aria-pressed="true"]')).toContainText(viewOrder[0].name)
  await expect(dashboard.locator('.views-heading h2')).toHaveText(viewOrder[0].name)
  expect(await dashboard.locator('.view-summary').innerText()).toBe(initialFilterSummary)
  await expect(dashboard.locator('.view-summary')).toContainText('最近 7 天')
  expect(await page.evaluate(() => localStorage.getItem('metricdeck.dashboard-views.v1'))).toBe(savedViews)

  await dashboard.getByTestId('dashboard-display-enter').click()
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dashboard).not.toHaveClass(/is-display-mode/)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  await expect(dashboard.getByTestId('view-card-kpi-monthly_revenue')).toBeVisible()
  await expect(dashboard.getByTestId('view-card-chart-monthly_revenue')).toBeVisible()
  await expect(dashboard.locator('.saved-view-select[aria-pressed="true"]')).toContainText(viewOrder[0].name)
  expect(await dashboard.locator('.view-summary').innerText()).toBe(initialFilterSummary)
  await expect(dashboard.locator('.view-summary')).toContainText('最近 7 天')
  expect(await dashboard.locator('[data-drag-card]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-drag-card'))
  )).toEqual(cardOrder)
  expect(await page.evaluate(() => localStorage.getItem('metricdeck.dashboard-views.v1'))).toBe(savedViews)
  await expect(dashboard.getByTestId('dashboard-display-enter')).toBeVisible()
})
