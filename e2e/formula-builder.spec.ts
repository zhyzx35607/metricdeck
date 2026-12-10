import { test, expect } from '@playwright/test'

test('creates, previews, saves, places, and reloads a derived revenue metric', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-10T12:00:00Z') })
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('formula-builder-open').click()

  await page.getByTestId('formula-label').fill('Revenue per order')
  await page.getByTestId('formula-metric-search').fill('季度收入')
  await page.getByTestId('formula-metric-metric-revenue').click()
  await page.getByTestId('formula-operator-divide').click()
  await page.getByTestId('formula-metric-search').fill('季度订单')
  await page.getByTestId('formula-metric-metric-orders').click()
  await expect(page.getByTestId('formula-expression')).toHaveValue('{metric-revenue} / {metric-orders}')
  await page.getByTestId('formula-format').selectOption('currency')
  await expect(page.getByTestId('formula-preview-value')).toContainText('90')
  await expect(page.getByTestId('formula-preview-value')).toContainText('$90.00')
  await expect(page.getByTestId('formula-preview-numerator')).toContainText(/720[\s,]?000/)
  await expect(page.getByTestId('formula-preview-denominator')).toContainText('8,000')
  await expect(page.getByTestId('formula-missing-data')).toContainText('缺少输入')
  await expect(page.getByTestId('formula-preview-previous')).toBeVisible()
  await expect(page.getByTestId('formula-preview-change')).toBeVisible()
  await expect(page.getByTestId('formula-preview-chart')).toBeVisible()

  await page.getByTestId('formula-save').click()
  const scorecard = page.getByTestId('derived-scorecard-derived-revenue-per-order')
  const chart = page.getByTestId('derived-chart-derived-revenue-per-order')
  await expect(scorecard).toBeVisible()
  await expect(scorecard).toContainText('90')
  await expect(chart).toBeVisible()
  const ticker = page.locator('.kpi-strip [data-testid="kpi-ticker-card"]').filter({ hasText: 'Revenue per order' })
  await expect(ticker).toBeVisible()
  await expect(ticker).toContainText('$')

  await page.getByTestId('formula-builder-open').click()
  await page.getByTestId('formula-label').fill('Conversion rate')
  await page.getByTestId('formula-expression').fill('percent({metric-orders}, {metric-visitors})')
  await expect(page.getByTestId('formula-expression')).toHaveValue('percent({metric-orders}, {metric-visitors})')
  await page.getByTestId('formula-format').selectOption('percent')
  await expect(page.getByTestId('formula-preview-value')).toContainText('8%')
  await expect(page.getByTestId('formula-preview-numerator')).toContainText('8,000')
  await expect(page.getByTestId('formula-preview-denominator')).toContainText('100,000')
  await page.getByTestId('formula-save').click()

  const conversionCard = page.getByTestId('derived-scorecard-derived-conversion-rate')
  const conversionChart = page.getByTestId('derived-chart-derived-conversion-rate')
  const conversionTicker = page.locator('.kpi-strip [data-testid="kpi-ticker-card"]').filter({ hasText: 'Conversion rate' })
  const revenueTicker = page.locator('.kpi-strip [data-testid="kpi-ticker-card"]').filter({ hasText: 'Revenue per order' })
  await expect(conversionCard).toBeVisible()
  await expect(conversionCard.locator('.derived-metric-value')).toContainText('8')
  await expect(conversionCard.locator('.derived-metric-value')).toContainText('%')
  await expect(conversionTicker).toBeVisible()

  const storedFormula = await page.evaluate(() => JSON.parse(localStorage.getItem('metricdeck.derived-metrics.v1') ?? '[]'))
  expect(storedFormula).toEqual(expect.arrayContaining([
    expect.objectContaining({ label: 'Revenue per order', formula: '{metric-revenue} / {metric-orders}', format: 'currency', scenarioId: 'revenue-example' }),
    expect.objectContaining({ label: 'Conversion rate', formula: 'percent({metric-orders}, {metric-visitors})', format: 'percent', scenarioId: 'revenue-example' })
  ]))

  const expectTrendPoints = async (trend: typeof chart, expected: Array<{ date: string; value: number }>) => {
    const points = trend.locator('svg circle[data-date][data-value]')
    await expect(points).toHaveCount(expected.length)
    for (const [index, point] of expected.entries()) {
      const circle = points.nth(index)
      await expect(circle).toHaveAttribute('data-date', point.date)
      const value = Number(await circle.getAttribute('data-value'))
      expect(value).toBeCloseTo(point.value, 2)
    }
  }

  const expectZeroDenominatorIsOmitted = async (trend: typeof chart) => {
    // The real 2026-10-01 seed observation is orders=0 and visitors=0, so it has no finite ratio.
    await expect(trend.locator('svg circle[data-date="2026-10-01"]')).toHaveCount(0)
  }

  const expectRatioBreakdown = async (card: typeof scorecard, numerator: RegExp, denominator: RegExp) => {
    const breakdown = card.locator('.derived-metric-ratio')
    await expect(breakdown).toContainText(numerator)
    await expect(breakdown).toContainText(denominator)
  }

  // The unfiltered view spans every real observation in the revenue example.
  await expectTrendPoints(conversionChart, [
    { date: '2026-10-31', value: 9.15 },
    { date: '2026-11-30', value: 10.5 },
    { date: '2026-12-10', value: 8 }
  ])
  await expectTrendPoints(chart, [
    { date: '2026-10-31', value: 91.8 },
    { date: '2026-11-30', value: 640000 / 7000 },
    { date: '2026-12-10', value: 90 }
  ])
  await expectZeroDenominatorIsOmitted(conversionChart)
  await expectZeroDenominatorIsOmitted(chart)
  await expectRatioBreakdown(scorecard, /720[\s,]?000/, /8[\s,]?000/)
  await expectRatioBreakdown(conversionCard, /8[\s,]?000/, /100[\s,]?000/)
  await expect(revenueTicker.locator('.kpi-value')).toContainText('90.00')
  await expect(conversionTicker.locator('.kpi-value')).toContainText('8.0')

  await page.getByTestId('derived-date-start').fill('2026-10-01')
  await page.getByTestId('derived-date-end').fill('2026-10-31')
  await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-10-01')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-10-31')
  await expect(conversionCard.locator('.derived-metric-value')).toContainText('9.2')
  await expect(conversionCard.locator('.derived-metric-value')).toContainText('%')
  await expect(scorecard.locator('.derived-metric-value')).toContainText('91.80')
  await expect(scorecard.locator('.derived-metric-value')).toContainText('$')
  await expectRatioBreakdown(scorecard, /280[\s,]?000/, /3[\s,]?050/)
  await expectRatioBreakdown(conversionCard, /3[\s,]?050/, /33[\s,]?333/)
  await expect(revenueTicker.locator('.kpi-value')).toContainText('91.80')
  await expect(conversionTicker.locator('.kpi-value')).toContainText('9.2')
  await expectTrendPoints(conversionChart, [{ date: '2026-10-31', value: 9.15 }])
  await expectTrendPoints(chart, [{ date: '2026-10-31', value: 91.8 }])
  await expectZeroDenominatorIsOmitted(conversionChart)
  await expectZeroDenominatorIsOmitted(chart)

  await page.getByTestId('derived-date-start').fill('2026-11-30')
  await page.getByTestId('derived-date-end').fill('2026-11-30')
  await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-11-30')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-11-30')
  await expect(conversionCard.locator('.derived-metric-value')).toContainText('10.5')
  await expect(conversionCard.locator('.derived-metric-value')).toContainText('%')
  await expect(scorecard.locator('.derived-metric-value')).toContainText('91.43')
  await expect(scorecard.locator('.derived-metric-value')).toContainText('$')
  await expect(conversionCard.locator('.derived-metric-change')).toHaveText('—')
  await expect(scorecard.locator('.derived-metric-change')).toHaveText('—')
  await expectRatioBreakdown(scorecard, /640[\s,]?000/, /7[\s,]?000/)
  await expectRatioBreakdown(conversionCard, /7[\s,]?000/, /66[\s,]?667/)
  await expect(revenueTicker.locator('.kpi-value')).toContainText('91.43')
  await expect(conversionTicker.locator('.kpi-value')).toContainText('10.5')
  await expectTrendPoints(conversionChart, [{ date: '2026-11-30', value: 10.5 }])
  await expectTrendPoints(chart, [{ date: '2026-11-30', value: 640000 / 7000 }])

  await page.getByTestId('derived-date-start').fill('2026-11-30')
  await page.getByTestId('derived-date-end').fill('2026-12-10')
  await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-11-30')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-12-10')
  await expect(conversionCard.locator('.derived-metric-value')).toContainText('8')
  await expect(conversionCard.locator('.derived-metric-value')).toContainText('%')
  await expect(scorecard.locator('.derived-metric-value')).toContainText('90.00')
  await expect(scorecard.locator('.derived-metric-value')).toContainText('$')
  await expectRatioBreakdown(scorecard, /720[\s,]?000/, /8[\s,]?000/)
  await expectRatioBreakdown(conversionCard, /8[\s,]?000/, /100[\s,]?000/)
  await expect(revenueTicker.locator('.kpi-value')).toContainText('90.00')
  await expect(conversionTicker.locator('.kpi-value')).toContainText('8.0')
  await expectTrendPoints(conversionChart, [
    { date: '2026-11-30', value: 10.5 },
    { date: '2026-12-10', value: 8 }
  ])
  await expectTrendPoints(chart, [
    { date: '2026-11-30', value: 640000 / 7000 },
    { date: '2026-12-10', value: 90 }
  ])

  await page.getByTestId('threshold-config-toggle').click()
  const warningThreshold = page.getByTestId('threshold-warning-derived-revenue-per-order')
  await page.getByTestId('threshold-critical-derived-revenue-per-order').fill('100')
  await expect(warningThreshold).toBeVisible()
  await warningThreshold.fill('89')
  await expect(page.getByTestId('metric-status-derived-revenue-per-order')).toHaveText('警告')
  const annotationMetric = page.locator('.annotation-details select')
  await page.locator('.annotation-details summary').click()
  await expect(annotationMetric.locator('option[value="derived-revenue-per-order"]')).toHaveText('Revenue per order')
  await annotationMetric.selectOption('derived-revenue-per-order')

  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('derived-view-measure-derived-revenue-per-order').check()
  await page.getByTestId('dashboard-view-open').click()
  await page.getByTestId('dashboard-view-name').fill('Revenue efficiency')
  await page.getByTestId('dashboard-view-save').click()
  await expect(page.getByTestId('view-card-kpi-derived-revenue-per-order')).toBeVisible()
  await expect(page.getByTestId('view-card-kpi-derived-revenue-per-order').locator('.metric-value')).toHaveText('$90.00')
  await expect(page.getByTestId('view-card-chart-derived-revenue-per-order')).toBeVisible()

  await page.reload()
  await page.getByTestId('scenario-revenue-example').click()
  await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-11-30')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-12-10')
  await expect(scorecard.locator('.derived-metric-value')).toContainText('90.00')
  await expect(conversionCard.locator('.derived-metric-value')).toContainText('8')
  await expectTrendPoints(conversionChart, [
    { date: '2026-11-30', value: 10.5 },
    { date: '2026-12-10', value: 8 }
  ])
  await expectTrendPoints(chart, [
    { date: '2026-11-30', value: 640000 / 7000 },
    { date: '2026-12-10', value: 90 }
  ])
  await expect(page.locator('.kpi-strip [data-testid="kpi-ticker-card"]').filter({ hasText: 'Revenue per order' })).toContainText('$')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('dashboard-view-open').click()
  await page.locator('.saved-view').filter({ hasText: 'Revenue efficiency' }).locator('.saved-view-select').click()
  await expect(page.getByTestId('view-card-kpi-derived-revenue-per-order').locator('.metric-value')).toHaveText('$90.00')
  await expect(page.getByTestId('view-card-chart-derived-revenue-per-order')).toBeVisible()
})
