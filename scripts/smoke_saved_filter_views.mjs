import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createWriteStream } from 'node:fs'
import { mkdir, mkdtemp, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const temporaryDirectory = resolve(process.env.TMPDIR || tmpdir())
const evidenceDirectory = await mkdtemp(join(temporaryDirectory, 'metricdeck-saved-filter-views-'))
const resultsDirectory = join(evidenceDirectory, 'playwright-results')
const nativePdfDirectory = join(evidenceDirectory, 'native-pdf')
const stdoutLog = createWriteStream(join(evidenceDirectory, 'runner.stdout.log'))
const stderrLog = createWriteStream(join(evidenceDirectory, 'runner.stderr.log'))
const combinedLog = createWriteStream(join(evidenceDirectory, 'runner.log'))
const smokeLog = createWriteStream(join(evidenceDirectory, 'smoke.log'))
const metadataPath = join(evidenceDirectory, 'run-metadata.json')
const testFiles = [
  'e2e/dashboard-filter-presets.spec.ts',
  'e2e/dashboard-pdf-export.spec.ts',
  'e2e/dashboard-csv-pdf-export.spec.ts'
]
const requiredEvidence = [
  ...[
    'east-90-days.png', 'south-30-days.png', 'restored-after-reload.png', 'after-delete.png',
    'views.json', 'invalid-warning.png', 'invalid-repaired.png', 'invalid-preset.json',
    'invalid-schema-warning.png', 'invalid-schema-repaired.png', 'invalid-schema-preset.json'
  ].map(name => join('filter-presets', name)),
  ...['east-90', 'south-30'].flatMap(name => [
    '.page.png', '.report.png', '.metrics.json', '.charts.json', '.pdfinfo.txt', '.pdf.txt',
    '.pdf-page-1.png', '.pdf-page-1.svg'
  ].map(suffix => join('csv-pdf', `${name}${suffix}`))),
  join('csv-pdf', 'summary.json')
]
const metadata = {
  startedAt: new Date().toISOString(),
  workspace,
  node: process.version,
  platform: `${process.platform}/${process.arch}`,
  testFiles,
  evidenceDirectory,
  resultsDirectory,
  nativePdfDirectory,
  requiredEvidence,
  evidenceValidated: false,
  evidenceFiles: [],
  chromiumPath: process.env.METRICDECK_CHROMIUM_PATH ?? null,
  playwright: { workers: 1, timeoutMs: 90_000, reporter: 'list' },
  poppler: {},
  port: null,
  display: process.env.DISPLAY ?? null,
  exitCode: null
}
let displayServer
let runner

function log(message) {
  const line = `[${new Date().toISOString()}] ${message}`
  console.log(line)
  smokeLog.write(`${line}\n`)
}

function logError(error) {
  const detail = error instanceof Error ? error.stack ?? error.message : String(error)
  const line = `[${new Date().toISOString()}] 失败：${detail}`
  console.error(line)
  smokeLog.write(`${line}\n`)
}

log(`[已保存筛选视图烟测] 证据目录：${evidenceDirectory}`)

try {
  await mkdir(resultsDirectory, { recursive: true })
  await mkdir(nativePdfDirectory, { recursive: true })
  log(`[已保存筛选视图烟测] 运行用例：${testFiles.join('、')}`)
  log(`[已保存筛选视图烟测] Node ${process.version}，平台 ${process.platform}/${process.arch}`)

  for (const command of ['pdfinfo', 'pdftotext', 'pdftocairo']) {
    const result = spawnSync(command, ['-v'], { encoding: 'utf8' })
    assert.equal(result.status, 0, `缺少 Poppler 工具 ${command}：${result.error?.message ?? result.stderr}`)
    const version = `${result.stdout}${result.stderr}`.trim().split('\n')[0]
    metadata.poppler[command] = version
    log(`[已保存筛选视图烟测] ${command}：${version}`)
  }

  let display = process.env.DISPLAY
  if (process.platform === 'linux' && !display) {
    displayServer = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1920x1080x24', '-nolisten', 'tcp'], {
      stdio: ['ignore', 'ignore', 'pipe', 'pipe']
    })
    let displayErrors = ''
    displayServer.stderr.on('data', chunk => {
      displayErrors += chunk.toString()
      smokeLog.write(`[Xvfb stderr] ${chunk}`)
    })
    const [displayNumber] = await Promise.race([
      once(displayServer.stdio[3], 'data'),
      once(displayServer, 'exit').then(() => { throw new Error(`Xvfb 提前退出：${displayErrors}`) }),
      delay(10_000).then(() => { throw new Error('Xvfb 未能在 10 秒内启动。') })
    ])
    assert.match(displayNumber.toString().trim(), /^\d+$/, 'Xvfb 未返回有效显示编号。')
    display = `:${displayNumber.toString().trim()}`
    metadata.display = display
    log(`[已保存筛选视图烟测] Xvfb 显示：${display}`)
  }

  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object', '无法预留本地应用端口。')
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))
  metadata.port = address.port

  log(`[已保存筛选视图烟测] 启动真实页面与 Chromium，端口：${address.port}`)
  runner = spawn(process.execPath, [
    join(workspace, 'node_modules/@playwright/test/cli.js'),
    'test',
    ...testFiles.map(testFile => join(workspace, testFile)),
    `--config=${join(workspace, 'playwright.config.ts')}`,
    '--workers=1',
    '--timeout=90000',
    '--reporter=list',
    `--output=${resultsDirectory}`
  ], {
    cwd: workspace,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      ...(display ? { DISPLAY: display } : {}),
      METRICDECK_TEST_PORT: String(address.port),
      METRICDECK_TEST_PREVIEW: '0',
      METRICDECK_PDF_NATIVE_OUTPUT: nativePdfDirectory,
      METRICDECK_SAVED_FILTER_VIEWS_EVIDENCE_DIR: evidenceDirectory
    }
  })

  runner.stdout.on('data', chunk => {
    stdoutLog.write(chunk)
    combinedLog.write(chunk)
    smokeLog.write(chunk)
    process.stdout.write(chunk)
  })
  runner.stderr.on('data', chunk => {
    stderrLog.write(chunk)
    combinedLog.write(chunk)
    smokeLog.write(chunk)
    process.stderr.write(chunk)
  })

  const [exitCode, signal] = await once(runner, 'close')
  process.exitCode = exitCode ?? 1
  metadata.exitCode = process.exitCode
  metadata.signal = signal ?? null
  if (exitCode !== 0) {
    log(`[已保存筛选视图烟测] Playwright 失败，退出码 ${exitCode}，信号 ${signal ?? '无'}。`)
  } else {
    for (const relativePath of requiredEvidence) {
      const file = await stat(join(evidenceDirectory, relativePath))
      assert.ok(file.isFile() && file.size > 0, `烟测未保存必要证据：${relativePath}`)
    }
    for (const filename of ['views.json', 'invalid-preset.json', 'invalid-schema-preset.json']) {
      const evidence = JSON.parse(await readFile(join(evidenceDirectory, 'filter-presets', filename), 'utf8'))
      assert.deepEqual(evidence.browserErrors, { console: [], page: [], http5xx: [] }, `${filename} 不应包含浏览器运行错误。`)
    }
    const summary = JSON.parse(await readFile(join(evidenceDirectory, 'csv-pdf', 'summary.json'), 'utf8'))
    assert.deepEqual(summary.runtimeErrors, [], 'CSV 筛选恢复和 PDF 导出不应包含运行错误。')
    assert.equal(summary.exports.length, 2, '必须保留两个 CSV 筛选组合的 PDF 导出证据。')
    for (const exported of summary.exports) {
      assert.equal(exported.nativePrint, true, 'CSV PDF 必须来自正式入口的原生打印。')
      assert.ok(exported.pdfPath.startsWith(`${nativePdfDirectory}/`), '原生 PDF 必须保存在本次证据目录。')
      assert.equal((await readFile(exported.pdfPath)).subarray(0, 5).toString(), '%PDF-', '原生 PDF 文件头无效。')
    }
    const nativePdfNames = (await readdir(nativePdfDirectory)).filter(name => /\.pdf$/i.test(name))
    assert.equal(nativePdfNames.length, 3, '必须实际生成工作台报告和两个 CSV 筛选报告，共三个原生 PDF。')
    metadata.evidenceValidated = true
    log('[已保存筛选视图烟测] 筛选预设、刷新恢复、原生 PDF、截图及 PDF 指标验证通过。')
  }
} catch (error) {
  process.exitCode = 1
  metadata.exitCode = process.exitCode
  logError(error)
} finally {
  await stop(runner)
  await stop(displayServer)
  metadata.finishedAt = new Date().toISOString()
  metadata.evidenceFiles = await collectEvidenceFiles(evidenceDirectory)
  await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`)
  log(`[已保存筛选视图烟测] 汇总日志：${join(evidenceDirectory, 'smoke.log')}`)
  log(`[已保存筛选视图烟测] Playwright 标准输出/错误：${join(evidenceDirectory, 'runner.stdout.log')} / ${join(evidenceDirectory, 'runner.stderr.log')}`)
  log(`[已保存筛选视图烟测] 运行清单：${metadataPath}`)
  log(`[已保存筛选视图烟测] 页面截图与 Playwright 附件：${resultsDirectory}`)
  log(`[已保存筛选视图烟测] 原生 PDF 与 Poppler 证据：${nativePdfDirectory}`)
  stdoutLog.end()
  stderrLog.end()
  combinedLog.end()
  smokeLog.end()
  await Promise.all([
    once(stdoutLog, 'close'),
    once(stderrLog, 'close'),
    once(combinedLog, 'close'),
    once(smokeLog, 'close')
  ])
}

async function collectEvidenceFiles(directory, prefix = '') {
  const files = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relativePath = join(prefix, entry.name)
    if (entry.isDirectory()) files.push(...await collectEvidenceFiles(join(directory, entry.name), relativePath))
    else if (entry.isFile()) files.push({ path: relativePath, bytes: (await stat(join(directory, entry.name))).size })
  }
  return files.sort((left, right) => left.path.localeCompare(right.path))
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null || !child.pid) return
  const exited = once(child, 'exit')
  child.kill('SIGTERM')
  if (!await Promise.race([exited.then(() => true), delay(2_000).then(() => false)])) {
    child.kill('SIGKILL')
    await exited
  }
}
