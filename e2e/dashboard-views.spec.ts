import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

test('imports CSV, saves an arranged filtered dashboard view, shares it read-only, and exports offline HTML', async ({ page, context }, testInfo) => {
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(resolve(process.cwd(), 'public/examples/subscription-metrics.csv'))
  await page.getByTestId('csv-date-column').selectOption('date')
  for (const measure of ['new_subscriptions', 'monthly_revenue', 'active_subscribers']) {
    await page.getByTestId(`csv-measure-${measure}`).check()
  }
  await page.getByTestId('csv-period').selectOption('90')
  await expect(page.locator('[data-testid^="csv-kpi-"]')).toHaveCount(3)

  await page.getByTestId('dashboard-view-open').click()
  for (const measure of ['new_subscriptions', 'monthly_revenue', 'active_subscribers']) {
    await expect(page.getByTestId(`view-card-kpi-${measure}`)).toBeVisible()
    await expect(page.getByTestId(`view-card-chart-${measure}`)).toBeVisible()
  }

  const firstCard = page.getByTestId('view-card-kpi-new_subscriptions')
  const secondCard = page.getByTestId('view-card-kpi-monthly_revenue')
  await firstCard.dragTo(secondCard)
  await expect.poll(() => page.locator('[data-drag-card^="kpi:"]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-testid'))
  )).toEqual([
    'view-card-kpi-monthly_revenue',
    'view-card-kpi-new_subscriptions',
    'view-card-kpi-active_subscribers'
  ])
  await page.getByTestId('dashboard-view-name').fill('Growth team · 90 days')
  await page.getByTestId('dashboard-view-save').click()
  const savedView = page.locator('.saved-view').filter({ hasText: 'Growth team · 90 days' })
  await expect(savedView).toBeVisible()
  await savedView.locator('.saved-view-select').click()

  const dashboardViews = page.getByTestId('dashboard-views')
  const filterSummary = dashboardViews.locator('.view-summary')
  const savedFilters = await filterSummary.innerText()
  const savedCardOrder = await dashboardViews.locator('[data-drag-card]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-drag-card'))
  )
  await dashboardViews.getByTestId('dashboard-display-enter').click()
  await expect(dashboardViews).toHaveClass(/is-display-mode/)
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  await expect(page.locator('.scorecards-header')).toBeHidden()
  await expect(dashboardViews.locator('.view-manager, .views-heading .view-actions')).toBeHidden()
  await expect(dashboardViews.getByTestId('dashboard-display-exit')).toBeVisible()

  await page.keyboard.press('Escape')
  await expect(dashboardViews).not.toHaveClass(/is-display-mode/)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  await expect(page.locator('.scorecards-header')).toBeVisible()
  expect(await filterSummary.innerText()).toBe(savedFilters)
  expect(await dashboardViews.locator('[data-drag-card]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-drag-card'))
  )).toEqual(savedCardOrder)

  await dashboardViews.getByTestId('dashboard-display-enter').click()
  await expect.poll(() => page.evaluate(() => Boolean(document.fullscreenElement))).toBe(true)
  await dashboardViews.getByTestId('dashboard-display-exit').click()
  await expect(dashboardViews).not.toHaveClass(/is-display-mode/)
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true)
  expect(await filterSummary.innerText()).toBe(savedFilters)
  expect(await dashboardViews.locator('[data-drag-card]').evaluateAll(cards =>
    cards.map(card => card.getAttribute('data-drag-card'))
  )).toEqual(savedCardOrder)

  await page.getByTestId('csv-measure-active_subscribers').uncheck()
  await page.getByTestId('csv-measure-active_subscribers').check()
  await expect(page.getByTestId('view-card-kpi-active_subscribers')).toBeVisible()
  await page.getByTestId('view-annotation').fill('Review the 90-day subscription trend with the growth team.')
  await page.getByTestId('view-annotation').press('Enter')
  await expect(page.locator('.annotation-list')).toContainText('Review the 90-day subscription trend with the growth team.')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('dashboard-view-html-export').click()
  ])
  const htmlPath = testInfo.outputPath('growth-team-dashboard.html')
  await download.saveAs(htmlPath)
  const exported = await context.newPage()
  await exported.goto(pathToFileURL(htmlPath).href)
  for (const measure of ['new_subscriptions', 'monthly_revenue', 'active_subscribers']) {
    await expect(exported.locator('body')).toContainText(measure)
  }
  await expect(exported.locator('body')).toContainText('Review the 90-day subscription trend with the growth team.')
  await expect(exported.locator('body')).toContainText(/90 days/i)
  expect(await exported.locator('script[src],link[rel="stylesheet"],img[src^="http"]').count()).toBe(0)
  await exported.close()

  await page.getByTestId('dashboard-view-share').click()
  const shareUrlInput = page.getByTestId('dashboard-view-share-url')
  await expect(shareUrlInput).toBeVisible()
  const sharedUrl = await shareUrlInput.inputValue()
  expect(sharedUrl).toContain('#dashboard-view=')
  const shared = await context.newPage()
  await shared.goto(new URL(sharedUrl, page.url()).toString())
  await expect(shared.getByTestId('shared-dashboard-view')).toBeVisible()
  await expect(shared.getByTestId('shared-dashboard-view')).toContainText(/90 days/i)
  for (const measure of ['new_subscriptions', 'monthly_revenue', 'active_subscribers']) {
    await expect(shared.getByTestId(`view-card-kpi-${measure}`)).toBeVisible()
    await expect(shared.getByTestId(`view-card-chart-${measure}`)).toBeVisible()
  }
  await expect(shared.getByTestId('shared-dashboard-view')).toContainText('Review the 90-day subscription trend with the growth team.')
  await expect(shared.getByTestId('shared-dashboard-view').locator('.save-view-form,.saved-view-tools,.rename-form,.annotation-form,[draggable="true"]')).toHaveCount(0)
  await expect(shared.getByTestId('shared-dashboard-view').getByRole('button', { name: /保存|重命名|复制|删除|编辑|添加卡片|移除卡片/i })).toHaveCount(0)
  await shared.close()
})
