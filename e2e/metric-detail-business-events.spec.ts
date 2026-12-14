import { expect, test } from '@playwright/test'
import { cloneScenarioDataset } from '../src/data/presets'

test('指标详情中的业务事件可创建、查看、编辑并删除', async ({ page }) => {
  test.setTimeout(60_000)

  const dataset = cloneScenarioDataset('revenue-example')
  await page.addInitScript(({ storageKey, initialDataset }) => {
    localStorage.setItem(storageKey, JSON.stringify(initialDataset))
  }, { storageKey: 'metricdeck.business-event-dashboard.v1', initialDataset: dataset })
  await page.goto('/')

  const trend = page.getByTestId('spark-trend-chart')
  const marker = trend.locator('.business-event-marker[data-start-date="2026-11-30"]')
  const editor = page.getByTestId('metric-detail-dialog').getByTestId('business-event-editor')

  await page.getByTestId('metric-detail-open-metric-revenue').click()
  await editor.getByTestId('event-add').click()
  await editor.getByTestId('event-title').fill('收入促销活动')
  await editor.getByTestId('event-start').fill('2026-11-30')
  await editor.getByTestId('event-end').fill('2026-11-30')
  await editor.getByTestId('event-description').fill('促销活动推动季度收入增长。')
  await editor.getByTestId('event-save').click()

  const event = editor.getByTestId('business-event-item').filter({ hasText: '收入促销活动' })
  await expect(event).toContainText('季度收入')
  await expect(marker).toHaveAttribute('data-event-kind', 'day')
  await page.getByTestId('metric-detail-close').click()
  await marker.locator('.business-event-target').click()
  const businessEventDialog = page.getByTestId('business-event-dialog')
  await expect(businessEventDialog.getByTestId('business-event-details')).toContainText('促销活动推动季度收入增长。')
  await businessEventDialog.getByRole('button', { name: '关闭业务事件' }).click()

  await page.getByTestId('metric-detail-open-metric-revenue').click()
  const editableEvent = editor.getByTestId('business-event-item').filter({ hasText: '收入促销活动' })
  await editableEvent.getByRole('button', { name: '编辑' }).click()
  await editor.getByTestId('event-description').fill('复盘确认，活动期间收入高于预期。')
  await editor.getByTestId('event-save').click()
  await expect(editableEvent).toContainText('复盘确认，活动期间收入高于预期。')

  await editableEvent.getByRole('button', { name: '删除' }).click()
  await expect(editor.getByTestId('business-event-item')).toHaveCount(0)
  await page.getByTestId('metric-detail-close').click()
  await expect(marker).toHaveCount(0)
})
