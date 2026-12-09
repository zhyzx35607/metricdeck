import { expect, test } from '@playwright/test'

test('诊断工作台 JSON 编辑器', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('open-studio-btn').click()
  const editor = page.getByTestId('json-editor-textarea')
  console.log('visible', await editor.isVisible(), 'enabled', await editor.isEnabled(), 'editable', await editor.isEditable(), 'box', await editor.boundingBox())
  console.log('state', await editor.evaluate(element => ({ value: (element as HTMLTextAreaElement).value.length, style: getComputedStyle(element).visibility, display: getComputedStyle(element).display, rects: element.getClientRects().length, disabled: (element as HTMLTextAreaElement).disabled, readOnly: (element as HTMLTextAreaElement).readOnly, parent: element.parentElement?.getBoundingClientRect().toJSON() })))
  await editor.fill('{}', { timeout: 10000 })
  const button = page.getByTestId('apply-json-btn')
  console.log('filled button', await button.count(), await button.isVisible().catch(() => false), await button.isEnabled().catch(() => false))
  console.log('footer', await page.evaluate(() => [...document.querySelectorAll('[data-testid]')].slice(-12).map(element => [element.getAttribute('data-testid'), element.getBoundingClientRect().toJSON(), getComputedStyle(element).visibility])))
  console.log('errors', await page.getByTestId('json-error-list').allTextContents().catch(() => []))
})
