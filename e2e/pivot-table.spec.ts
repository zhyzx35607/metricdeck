import { test, expect, type Locator } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const samplePath = resolve(process.cwd(), 'public/examples/region-month-sales.csv')

test('透视销售数据并在刷新后恢复配置、导出筛选结果', async ({ page }) => {
  await page.goto('/')
  await page.getByTestId('csv-scorecards-open').click()
  await page.getByTestId('csv-file-input').setInputFiles(samplePath)
  await expect(page.getByTestId('csv-file-name')).toContainText('region-month-sales.csv')
  await page.getByTestId('pivot-table-open').click()

  await page.getByTestId('pivot-row-dimension').selectOption('地区')
  await page.getByTestId('pivot-column-dimension').selectOption('月份')
  await page.getByTestId('pivot-measure').selectOption('销售额')
  await page.getByTestId('pivot-aggregation').selectOption('sum')
  await expect(page.getByTestId('pivot-row-dimension')).toHaveValue('地区')
  await expect(page.getByTestId('pivot-column-dimension')).toHaveValue('月份')

  const pivotTable = page.getByTestId('pivot-table')
  await expect(pivotTable).toBeVisible()
  await expect(pivotTable).toContainText('（空白）')
  await expectPivotCell(pivotTable, '华东', '2026-01', '400')
  await expectPivotCell(pivotTable, '华南', '2026-01', '0')
  await expect(page.getByTestId('pivot-grand-total')).toContainText('1,250')

  await page.getByTestId('pivot-aggregation').selectOption('average')
  await expectPivotCell(pivotTable, '华东', '2026-01', '200')
  await expectPivotCell(pivotTable, '华东', '2026-03', '25')
  await expect(page.getByTestId('pivot-grand-total')).toContainText('125')

  await page.getByTestId('pivot-aggregation').selectOption('count')
  await expectPivotCell(pivotTable, '华东', '2026-01', '2')
  await expect(page.getByTestId('pivot-grand-total')).toContainText('10')

  await page.getByTestId('pivot-aggregation').selectOption('sum')
  const [allDataDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('pivot-export').click()
  ])
  const allDataRows = await readCsvDownload(allDataDownload)
  const [allDataHeaders] = allDataRows
  const allMonthIndexes = ['2026-01', '2026-02', '2026-03'].map(month => allDataHeaders!.indexOf(month))
  const allNorthRow = allDataRows.find(row => row[0] === '华北')
  const blankRegionRow = allDataRows.find(row => row[0] === '（空白）')
  expect(allNorthRow).toBeDefined()
  expect(allNorthRow![allMonthIndexes[0]!]).toBe('')
  expect(allNorthRow![allMonthIndexes[1]!]).toBe('400')
  expect(allNorthRow![allMonthIndexes[2]!]).toBe('')
  expect(blankRegionRow).toBeDefined()
  const allDataTotal = allDataRows.find(row => row[0] === '总计')
  expect(allDataTotal).toBeDefined()
  expect(allDataTotal![allMonthIndexes[0]!]).toBe('400')
  expect(allDataTotal![allMonthIndexes[1]!]).toBe('650')
  expect(allDataTotal![allMonthIndexes[2]!]).toBe('200')
  expect(allDataTotal!.at(-1)).toBe('1250')

  await page.getByTestId('pivot-filter-field').selectOption('地区')
  await page.getByTestId('pivot-filter-value').selectOption({ label: '华北' })
  await expect(pivotTable).toContainText('华北')
  await expect(pivotTable).not.toContainText('华东')
  await expect(page.getByTestId('pivot-grand-total')).toContainText('400')

  await page.getByTestId('pivot-save-name').fill('华北筛选')
  await page.getByTestId('pivot-save').click()
  await expect(page.getByTestId('pivot-saved-configs')).toContainText('华北筛选')

  await page.getByTestId('pivot-aggregation').selectOption('count')
  await page.reload()
  await page.getByTestId('csv-scorecards-open').click()
  await expect(page.getByTestId('csv-file-name')).toContainText('region-month-sales.csv')
  await page.getByTestId('pivot-table-open').click()

  await page.getByTestId('pivot-row-dimension').selectOption('月份')
  await page.getByTestId('pivot-column-dimension').selectOption('地区')
  await page.getByTestId('pivot-aggregation').selectOption('count')
  await page.getByTestId('pivot-filter-field').selectOption('地区')
  await page.getByTestId('pivot-filter-value').selectOption({ label: '华南' })
  await expect(page.getByTestId('pivot-saved-configs')).toContainText('华北筛选')
  await page.getByTestId('pivot-saved-configs').selectOption({ label: '华北筛选' })
  await page.getByTestId('pivot-load').click()

  await expect(page.getByTestId('pivot-row-dimension')).toHaveValue('地区')
  await expect(page.getByTestId('pivot-column-dimension')).toHaveValue('月份')
  await expect(page.getByTestId('pivot-measure')).toHaveValue('销售额')
  await expect(page.getByTestId('pivot-aggregation')).toHaveValue('sum')
  await expect(page.getByTestId('pivot-filter-field')).toHaveValue('地区')
  await expect(page.getByTestId('pivot-filter-value')).toHaveValue('__value__华北')

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('pivot-export').click()
  ])
  const exportedRows = await readCsvDownload(download)
  const [headers] = exportedRows
  expect(headers).toContain('2026-01')
  expect(headers).toContain('2026-02')
  expect(headers).toContain('2026-03')

  const northRow = exportedRows.find(row => row[0] === '华北')
  expect(northRow).toBeDefined()
  expect(northRow![headers!.indexOf('2026-01')]).toBe('')
  expect(northRow![headers!.indexOf('2026-02')]).toBe('400')
  expect(northRow![headers!.indexOf('2026-03')]).toBe('')
  const exported = exportedRows.flat().join(',')
  expect(exported).not.toContain('华东')
  expect(exported).not.toContain('华南')
  expect(exported).not.toContain('（空白）')

  const totalRow = exportedRows.find(row => row[0] === '总计')
  expect(totalRow).toBeDefined()
  expect(totalRow![headers!.indexOf('2026-01')]).toBe('')
  expect(totalRow![headers!.indexOf('2026-02')]).toBe('400')
  expect(totalRow![headers!.indexOf('2026-03')]).toBe('')
  expect(totalRow!.at(-1)).toBe('400')
})

async function expectPivotCell(
  table: Locator,
  rowLabel: string,
  columnLabel: string,
  expected: string
): Promise<void> {
  const headerCells = await table.locator('thead tr').last().locator('th, td').allInnerTexts()
  const columnIndex = headerCells.findIndex(value => normalize(value) === columnLabel)
  expect(columnIndex, `找不到透视表列 ${columnLabel}`).toBeGreaterThanOrEqual(0)

  const rows = table.locator('tbody tr')
  for (let index = 0; index < await rows.count(); index += 1) {
    const cells = rows.nth(index).locator('th, td')
    if (normalize(await cells.first().innerText()) === rowLabel) {
      expect(normalize(await cells.nth(columnIndex).innerText())).toBe(expected)
      return
    }
  }
  throw new Error(`找不到透视表行 ${rowLabel}`)
}

function normalize(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

function parseCsvRow(row: string): string[] {
  const cells: string[] = []
  let cell = ''
  let quoted = false
  for (let index = 0; index < row.length; index += 1) {
    const character = row[index]!
    if (character === '"' && quoted && row[index + 1] === '"') {
      cell += '"'
      index += 1
    } else if (character === '"') {
      quoted = !quoted
    } else if (character === ',' && !quoted) {
      cells.push(cell)
      cell = ''
    } else {
      cell += character
    }
  }
  cells.push(cell)
  return cells
}

async function readCsvDownload(download: import('@playwright/test').Download): Promise<string[][]> {
  const downloadPath = await download.path()
  expect(downloadPath).not.toBeNull()
  const csv = (await readFile(downloadPath!, 'utf8')).replace(/^\uFEFF/, '')
  return csv.trimEnd().split(/\r?\n/).map(parseCsvRow)
}
