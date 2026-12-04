import { test, expect } from '@playwright/test'

function countWeekdays(start: Date, end: Date): number {
  let count = 0
  for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.getUTCDay()
    if (day !== 0 && day !== 6) count += 1
  }
  return count
}

function quarterDates(today: Date) {
  const firstMonth = Math.floor(today.getUTCMonth() / 3) * 3
  return {
    start: new Date(Date.UTC(today.getUTCFullYear(), firstMonth, 1)),
    end: new Date(Date.UTC(today.getUTCFullYear(), firstMonth + 3, 0))
  }
}

function displayedNumber(value: string): number {
  return Number(value.replace(/[^\d.-]/g, ''))
}

function expectAmount(locatorText: string, expected: number): void {
  expect(displayedNumber(locatorText)).toBeCloseTo(expected, 2)
}

test('sets and edits a quarterly revenue goal, reloads it, and adds its dashboard card', async ({ page }) => {
  test.setTimeout(60000)
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()

  const revenueCard = page.getByTestId('kpi-ticker-card').filter({ hasText: 'Quarterly Revenue' })
  await expect(revenueCard).toBeVisible()
  const underlyingRevenue = displayedNumber(await revenueCard.getByTestId('kpi-display-value').innerText())
  expect(underlyingRevenue).toBe(720000)

  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const panel = page.getByTestId('goal-panel')
  await expect(panel).toBeVisible()
  const observationHistory = page.locator('.metric-observations tbody')
  const savedObservationHistory = await observationHistory.innerText()
  const finalObservation = displayedNumber(await observationHistory.locator('tr').last().locator('td').nth(1).innerText())
  expect(finalObservation).toBe(underlyingRevenue)
  await page.getByTestId('goal-period').selectOption('quarter')
  await page.getByTestId('goal-pacing').selectOption('weekdays')
  await expect(page.getByTestId('goal-baseline')).toHaveValue('0')

  const today = new Date()
  const { start, end } = quarterDates(today)
  const asOf = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  const remainingStart = new Date(asOf)
  remainingStart.setUTCDate(remainingStart.getUTCDate() + 1)
  const remainingWeekdays = countWeekdays(remainingStart, end)
  const elapsedWeekdays = countWeekdays(start, asOf)
  const fullPeriodWeekdays = countWeekdays(start, end)
  expect(remainingWeekdays).toBeGreaterThan(0)

  const initialTarget = underlyingRevenue + remainingWeekdays * 1000
  await page.getByTestId('goal-target').fill(String(initialTarget))
  const saveGoal = page.getByRole('button', { name: 'Set goal' })
  await saveGoal.scrollIntoViewIfNeeded()
  await saveGoal.click()
  await expect(panel.getByTestId('goal-planned')).toBeVisible()

  const plannedAtInitialTarget = initialTarget * elapsedWeekdays / fullPeriodWeekdays
  const projectedRevenue = underlyingRevenue * fullPeriodWeekdays / elapsedWeekdays
  expectAmount(await panel.locator('.goal-progress-summary strong').innerText(), underlyingRevenue)
  expectAmount(await page.getByTestId('goal-planned').innerText(), plannedAtInitialTarget)
  expectAmount(await page.getByTestId('goal-remaining').innerText(), initialTarget - underlyingRevenue)
  expectAmount(await page.getByTestId('goal-required-pace').innerText(), 1000)
  expectAmount(await page.getByTestId('goal-projection').innerText(), projectedRevenue)
  await expect(panel.getByText('Linear projection')).toBeVisible()

  const updatedTarget = underlyingRevenue + remainingWeekdays * 2000
  await page.getByTestId('goal-target').fill(String(updatedTarget))
  await page.getByRole('button', { name: 'Save target' }).click()
  expectAmount(await panel.locator('.goal-progress-summary strong').innerText(), underlyingRevenue)
  expectAmount(await page.getByTestId('goal-remaining').innerText(), updatedTarget - underlyingRevenue)
  expectAmount(await page.getByTestId('goal-required-pace').innerText(), 2000)
  expect(await observationHistory.innerText()).toBe(savedObservationHistory)

  await page.reload()
  await page.getByRole('button', { name: 'Revenue Goals' }).click()
  await page.getByRole('button', { name: 'View goal' }).click()
  expect(await page.locator('.metric-observations tbody').innerText()).toBe(savedObservationHistory)
  await expect(page.getByTestId('goal-target')).toHaveValue(String(updatedTarget))
  await expect(page.getByTestId('goal-period')).toHaveValue('quarter')
  await expect(page.getByTestId('goal-pacing')).toHaveValue('weekdays')
  expectAmount(await page.getByTestId('goal-required-pace').innerText(), 2000)

  await page.getByTestId('metric-detail-close').click()
  await page.getByTestId('edit-mode-toggle').click()
  await page.locator('[aria-label="Replace chart"]').first().selectOption('goal')
  const goalCard = page.getByTestId('goal-pacing-card')
  await expect(goalCard).toBeVisible()
  await expect(goalCard).toContainText('Quarterly Revenue')
  await expect(goalCard).toContainText(updatedTarget.toLocaleString('en-US'))
})
