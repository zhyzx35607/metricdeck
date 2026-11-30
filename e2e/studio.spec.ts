import { test, expect } from '@playwright/test'

test('scales 1920×1080 stage, switches all presets, edits the layout and exports snapshots', async ({ page }) => {
  await page.setViewportSize({width:1920,height:1080})
  await page.goto('/')
  const stage = page.getByTestId('auto-scale-canvas')
  await expect(stage).toHaveCSS('width','1920px')
  await expect(stage).toHaveCSS('height','1080px')
  await page.getByTestId('open-studio-btn').click()
  for (const scenario of ['ai-compute','supply-chain','finance','agent-eval','smart-campus']) {
    await page.getByTestId(`preset-btn-${scenario}`).click()
    await expect(page.locator('.deck-main-title')).not.toBeEmpty()
  }
  await page.getByTestId('drawer-close-btn').click()
  await page.getByTestId('edit-mode-toggle').click()
  await expect(page.getByRole('button',{name:'Undo'})).toBeVisible()
  const original = await page.locator('.dashboard-slot').first().getAttribute('data-card')
  await page.locator('[aria-label="Replace chart"]').first().selectOption('radar')
  await expect(page.locator('.dashboard-slot').first()).toHaveAttribute('data-card','radar')
  await page.getByRole('button',{name:'Undo'}).click()
  await expect(page.locator('.dashboard-slot').first()).toHaveAttribute('data-card',original!)
  const exports: Array<{filename:string;mimeType:string;size:number}> = []
  page.on('console', message => {
    if(message.type() === 'error') throw new Error(message.text())
  })
  await page.evaluate(() => window.addEventListener('metricdeck-download', event => {
    const detail = (event as CustomEvent).detail
    ;(window as unknown as {__exports: unknown[]}).__exports.push(detail)
  }))
  await page.evaluate(() => { (window as unknown as {__exports: unknown[]}).__exports = [] })
  await page.getByTestId('open-studio-btn').click()
  for (const id of ['export-svg-btn','export-html-btn','export-png-btn']) {
    await page.getByTestId(id).evaluate((button: HTMLButtonElement) => button.click())
    if(id === 'export-png-btn') await expect(page.getByText('PNG ready')).toBeVisible({timeout:20000})
    await page.waitForTimeout(100)
  }
  const records = await page.evaluate(() => (window as unknown as {__exports: typeof exports}).__exports)
  expect(records).toHaveLength(3)
  expect(records.map(item => item.mimeType)).toEqual(expect.arrayContaining(['image/svg+xml','text/html','image/png']))
  expect(records.every(item => item.size > 100)).toBe(true)
})

test('generates and applies an offline AI cluster preview', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('open-studio-btn').click()
  await page.getByLabel('Generate a dashboard from a prompt').fill('GPU Token gateway with P99 traces')
  await page.getByRole('button',{name:'Generate offline preview'}).click()
  await expect(page.locator('.deck-main-title')).toContainText('GPU Token gateway')
  await expect(page.getByTestId('live-studio-drawer')).toBeHidden()
})
