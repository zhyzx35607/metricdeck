import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'

test('enters dashboard display mode and returns with Escape', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(resolve(process.cwd(), 'public/examples/subscription-metrics.csv'))
  await page.getByTestId('csv-date-column').selectOption('date')
  await page.getByTestId('csv-measure-monthly_revenue').check()
  await page.getByTestId('csv-period').selectOption('90')
  await page.getByTestId('dashboard-view-open').click()

  const dashboard = page.getByTestId('dashboard-views')
  await expect(dashboard.getByTestId('view-card-kpi-monthly_revenue')).toBeVisible()
  await expect(dashboard.getByTestId('view-card-chart-monthly_revenue')).toBeVisible()
  await page.getByTestId('dashboard-view-name').fill('Display mode smoke test')
  await page.getByTestId('dashboard-view-save').click()
  const savedView = page.locator('.saved-view').filter({ hasText: 'Display mode smoke test' })
  await expect(savedView).toBeVisible()
  await savedView.locator('.saved-view-select').click()
  await expect(savedView.locator('.saved-view-select')).toHaveAttribute('aria-pressed', 'true')
  const filterSummary = await dashboard.locator('.view-summary').innerText()
  const cardOrder = await dashboard.locator('[data-drag-card]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-drag-card'))
  )

  await dashboard.getByTestId('dashboard-display-enter').click()
  await expect(dashboard).toHaveClass(/is-display-mode/)
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  await expect(page.locator('.scorecards-header')).toBeHidden()
  await expect(dashboard.locator('.view-manager, .views-heading .view-actions')).toBeHidden()
  await expect(dashboard.getByTestId('dashboard-display-exit')).toBeVisible()

  await dashboard.getByTestId('dashboard-display-exit').click()
  await expect(dashboard).not.toHaveClass(/is-display-mode/)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)

  await dashboard.getByTestId('dashboard-display-enter').click()
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  await page.keyboard.press('Escape')
  await expect(dashboard).not.toHaveClass(/is-display-mode/)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  await expect(dashboard.getByTestId('view-card-kpi-monthly_revenue')).toBeVisible()
  await expect(dashboard.getByTestId('view-card-chart-monthly_revenue')).toBeVisible()
  await expect(savedView.locator('.saved-view-select')).toHaveAttribute('aria-pressed', 'true')
  expect(await dashboard.locator('.view-summary').innerText()).toBe(filterSummary)
  expect(await dashboard.locator('[data-drag-card]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-drag-card'))
  )).toEqual(cardOrder)
  await expect(dashboard.getByTestId('dashboard-display-enter')).toBeVisible()
})
