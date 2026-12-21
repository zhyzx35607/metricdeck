import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { access, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR ?? await mkdtemp(join(process.env.TMPDIR ?? tmpdir(), 'metricdeck-indicator-details-'))
await mkdir(artifactDirectory, { recursive: true })
const logPath = join(artifactDirectory, 'smoke.log')
const csvPath = join(artifactDirectory, 'indicator-detail-sample.csv')
const secondCsvPath = join(artifactDirectory, 'indicator-detail-second-filter.csv')
const screenshotPath = join(artifactDirectory, 'indicator-detail-filtered.png')
const secondScreenshotPath = join(artifactDirectory, 'indicator-detail-second-filter.png')
const closedScreenshotPath = join(artifactDirectory, 'dashboard-state-after-close.png')
const failureScreenshotPath = join(artifactDirectory, 'indicator-detail-failure.png')
const logLines = []
const browserErrors = []
let server
let browser
let context
let page
let failure

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`
  logLines.push(line)
  console.log(line)
}

log(`指标详情 CSV 烟测产物目录：${artifactDirectory}`)

try {
  await rm(failureScreenshotPath, { force: true })
  const port = await reservePort()
  const baseUrl = `http://127.0.0.1:${port}`
  if (!await hasPlaywrightDependency()) await installDependencies()
  else log('检测到现有 Playwright 依赖，跳过重复 npm ci。')
  const { chromium, expect } = await import('@playwright/test')
  server = startVite(port)
  log(`Vite 已启动，等待 ${baseUrl}`)
  await waitForServer(baseUrl, server)

  const launchOptions = { headless: true }
  if (process.env.METRICDECK_CHROMIUM_PATH) launchOptions.executablePath = process.env.METRICDECK_CHROMIUM_PATH
  browser = await chromium.launch(launchOptions)
  context = await browser.newContext({ acceptDownloads: true, viewport: { width: 1600, height: 1000 } })
  page = await context.newPage()
  monitorPage(page)

  await page.clock.install({ time: new Date('2026-12-14T12:00:00Z') })
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 90_000 })
  await page.getByTestId('scenario-revenue-example').click()
  await page.getByTestId('metric-detail-open-metric-revenue').click()

  const dialog = page.getByTestId('metric-detail-dialog')
  const startDate = dialog.getByTestId('comparison-current-start')
  const endDate = dialog.getByTestId('comparison-current-end')
  const previousStartDate = dialog.getByTestId('comparison-previous-start')
  const previousEndDate = dialog.getByTestId('comparison-previous-end')
  const observations = dialog.getByRole('region', { name: '指标观测历史' }).locator('tbody tr')
  const exportButton = dialog.getByTestId('metric-detail-export-csv')

  await startDate.fill('2026-11-30')
  await endDate.fill('2026-12-14')
  await previousStartDate.fill('2026-10-31')
  await previousEndDate.fill('2026-10-31')

  await expect(startDate).toHaveValue('2026-11-30')
  await expect(endDate).toHaveValue('2026-12-14')
  await expect(previousStartDate).toHaveValue('2026-10-31')
  await expect(previousEndDate).toHaveValue('2026-10-31')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-11-30', '2026-12-14'])
  await expect(observations.locator('td:last-child')).toHaveText(['640,000 $', '720,000 $'])
  await expect(dialog.getByTestId('comparison-current-value')).toHaveText('440,000 $')
  await expect(dialog.getByTestId('comparison-previous-value')).toHaveText('280,000 $')
  const firstObservedInputs = await readObservationInputs(observations)
  assert.deepEqual(firstObservedInputs, [['2026-11-30', 640000], ['2026-12-14', 720000]])

  const [download] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  const filename = 'metricdeck-季度收入-2026-11-30_2026-12-14.csv'
  assert.equal(download.suggestedFilename(), filename, 'CSV 文件名应遵循当前日期筛选范围。')
  await download.saveAs(csvPath)
  const csv = await readFile(csvPath, 'utf8')
  const expectedCsv = observationsToCsv(firstObservedInputs)
  assert.equal(csv, expectedCsv, 'CSV 应导出筛选后的原始观测，而非周期对比计算值。')
  assert.ok(!csv.includes('440000'), 'CSV 不应将本期计算增量写成观测值。')
  assert.ok(!csv.includes('280000'), 'CSV 不应将上期计算结果写入当前筛选结果。')

  await page.screenshot({ path: screenshotPath, fullPage: true })
  log(`日期筛选：2026-11-30 至 2026-12-14；上期计算范围：2026-10-31 至 2026-10-31`)
  log(`实际计算输入：${JSON.stringify(firstObservedInputs)}；CSV 与指标观测表一致。`)
  log(`对比计算：本期 ${await dialog.getByTestId('comparison-current-value').innerText()}；上期 ${await dialog.getByTestId('comparison-previous-value').innerText()}`)

  await startDate.fill('2026-10-01')
  await endDate.fill('2026-10-31')
  await previousStartDate.fill('2026-10-01')
  await previousEndDate.fill('2026-10-01')
  await expect(startDate).toHaveValue('2026-10-01')
  await expect(endDate).toHaveValue('2026-10-31')
  await expect(previousStartDate).toHaveValue('2026-10-01')
  await expect(previousEndDate).toHaveValue('2026-10-01')
  await expect(observations.locator('td:first-child')).toHaveText(['2026-10-01', '2026-10-31'])
  await expect(observations.locator('td:last-child')).toHaveText(['0 $', '280,000 $'])
  await expect(dialog.getByTestId('comparison-current-value')).toHaveText('280,000 $')
  await expect(dialog.getByTestId('comparison-previous-value')).toHaveText('0 $')
  const secondObservedInputs = await readObservationInputs(observations)
  assert.deepEqual(secondObservedInputs, [['2026-10-01', 0], ['2026-10-31', 280000]])

  const [secondDownload] = await Promise.all([page.waitForEvent('download'), exportButton.click()])
  const secondFilename = 'metricdeck-季度收入-2026-10-01_2026-10-31.csv'
  assert.equal(secondDownload.suggestedFilename(), secondFilename, '第二份 CSV 文件名应遵循第二组日期筛选范围。')
  await secondDownload.saveAs(secondCsvPath)
  const secondCsv = await readFile(secondCsvPath, 'utf8')
  const expectedSecondCsv = observationsToCsv(secondObservedInputs)
  assert.equal(secondCsv, expectedSecondCsv, '第二份 CSV 应只导出第二组日期筛选范围内的原始观测。')
  assert.ok(!secondCsv.includes('640000'), '第二份 CSV 不应残留第一组筛选中的观测。')
  assert.ok(!secondCsv.includes('720000'), '第二份 CSV 不应残留第一组筛选中的观测。')

  await page.screenshot({ path: secondScreenshotPath, fullPage: true })
  log(`第二组日期筛选：2026-10-01 至 2026-10-31；上期计算范围：2026-10-01 至 2026-10-01`)
  log(`第二组实际计算输入：${JSON.stringify(secondObservedInputs)}；CSV 与指标观测表一致。`)
  log(`第二组对比计算：本期 ${await dialog.getByTestId('comparison-current-value').innerText()}；上期 ${await dialog.getByTestId('comparison-previous-value').innerText()}`)

  await dialog.getByTestId('metric-detail-close').click()
  await expect(dialog).not.toBeVisible()
  await expect(page.getByTestId('dashboard-cockpit')).toBeVisible()
  await expect(page.getByTestId('scenario-revenue-example')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('derived-date-start')).toHaveValue('2026-10-01')
  await expect(page.getByTestId('derived-date-end')).toHaveValue('2026-10-31')
  await page.screenshot({ path: closedScreenshotPath, fullPage: true })
  log('关闭指标详情后仍保留收入与成本目标场景及看板日期范围：2026-10-01 至 2026-10-31')

  log(`下载文件：${filename}；${secondFilename}`)
  log(`CSV 样例：${JSON.stringify(csv)}；第二组：${JSON.stringify(secondCsv)}`)
  log(`截图：${screenshotPath}；第二组：${secondScreenshotPath}；关闭详情后：${closedScreenshotPath}`)
  assert.deepEqual(browserErrors, [], `浏览器运行期间出现错误：\n${browserErrors.join('\n')}`)
  log('指标详情 CSV 烟测通过。')
} catch (error) {
  failure = error
  log(`烟测失败：${error instanceof Error ? error.stack ?? error.message : String(error)}`)
  if (page) {
    try {
      await page.screenshot({ path: failureScreenshotPath, fullPage: true })
      log(`失败截图：${failureScreenshotPath}`)
    } catch (screenshotError) {
      log(`无法保存失败截图：${screenshotError instanceof Error ? screenshotError.message : String(screenshotError)}`)
    }
  }
} finally {
  try {
    await context?.close()
  } catch (error) {
    log(`关闭浏览器上下文失败：${error instanceof Error ? error.message : String(error)}`)
    failure ??= error
  }
  try {
    await browser?.close()
  } catch (error) {
    log(`关闭浏览器失败：${error instanceof Error ? error.message : String(error)}`)
    failure ??= error
  }
  try {
    await stopVite(server)
  } catch (error) {
    log(`停止 Vite 失败：${error instanceof Error ? error.message : String(error)}`)
    failure ??= error
  }
  try {
    log(`日志：${logPath}`)
    await writeFile(logPath, `${logLines.join('\n')}\n`, 'utf8')
  } catch (error) {
    console.error(`无法保存烟测日志：${error instanceof Error ? error.message : String(error)}`)
    failure ??= error
  }
}

if (failure) {
  console.error(failure)
  process.exitCode = 1
}

function monitorPage(monitoredPage) {
  monitoredPage.on('console', message => {
    if (message.type() === 'error') {
      const entry = `console.error ${monitoredPage.url()}: ${message.text()}`
      browserErrors.push(entry)
      log(entry)
    }
  })
  monitoredPage.on('pageerror', error => {
    const entry = `pageerror ${monitoredPage.url()}: ${error.message}`
    browserErrors.push(entry)
    log(entry)
  })
  monitoredPage.on('response', response => {
    if (response.status() >= 500) {
      const entry = `HTTP ${response.status()} ${response.url()}`
      browserErrors.push(entry)
      log(entry)
    }
  })
}

async function installDependencies() {
  log('正在根据 package-lock.json 安装项目依赖：npm ci')
  const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['ci'], {
    cwd: workspace,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', output => log(`npm ci stdout: ${String(output).trimEnd()}`))
  child.stderr.on('data', output => log(`npm ci stderr: ${String(output).trimEnd()}`))
  await new Promise((resolve, reject) => {
    child.once('error', reject)
    child.once('exit', (code, signal) => {
      if (code === 0) {
        log('npm ci 安装依赖完成。')
        resolve()
      } else {
        reject(new Error(`npm ci 安装依赖失败：code=${code ?? 'null'} signal=${signal ?? 'null'}`))
      }
    })
  })
}

async function hasPlaywrightDependency() {
  try {
    await access(join(workspace, 'node_modules/@playwright/test/package.json'))
    return true
  } catch {
    return false
  }
}

async function readObservationInputs(rows) {
  const inputs = []
  for (const row of await rows.all()) {
    const cells = row.locator('td')
    const date = (await cells.nth(0).innerText()).trim()
    const displayedValue = (await cells.nth(1).innerText()).trim()
    const value = Number(displayedValue.replace(/[^0-9.-]/g, ''))
    assert.ok(date && Number.isFinite(value), `无法读取有效的观测输入：${date} / ${displayedValue}`)
    inputs.push([date, value])
  }
  return inputs
}

function observationsToCsv(inputs) {
  return ['\uFEFF日期,指标值', ...inputs.map(([date, value]) => `${date},${value}`)].join('\r\n')
}

async function reservePort() {
  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object', '无法预留 Vite 端口。')
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))
  return address.port
}

function startVite(port) {
  const child = spawn(
    process.execPath,
    ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { cwd: workspace, stdio: ['ignore', 'pipe', 'pipe'] }
  )
  child.on('error', error => { child.spawnError = error })
  child.stdout.setEncoding('utf8')
  child.stderr.setEncoding('utf8')
  child.stdout.on('data', output => log(`vite stdout: ${String(output).trimEnd()}`))
  child.stderr.on('data', output => log(`vite stderr: ${String(output).trimEnd()}`))
  child.on('exit', (code, signal) => log(`Vite 已退出：code=${code ?? 'null'} signal=${signal ?? 'null'}`))
  return child
}

async function waitForServer(url, child) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    if (child.spawnError) throw new Error(`无法启动 Vite：${child.spawnError.message}`)
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`Vite 提前退出，代码 ${child.exitCode ?? child.signalCode}。`)
    }
    try {
      const response = await fetch(url)
      if (response.status >= 500) throw new Error(`Vite 返回 HTTP ${response.status}：${url}`)
      if (response.ok) return
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('Vite 返回')) throw error
    }
    await delay(250)
  }
  throw new Error(`MetricDeck 未能在 30 秒内启动：${url}`)
}

async function stopVite(child) {
  if (!child || !child.pid || child.exitCode !== null || child.signalCode !== null) return
  const exited = once(child, 'exit').then(() => true)
  child.kill('SIGTERM')
  if (!await Promise.race([exited, delay(2_000).then(() => false)])) {
    child.kill('SIGKILL')
    await exited
  }
}
