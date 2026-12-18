import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const evidenceRoot = await mkdtemp(join(tmpdir(), 'metricdeck-pdf-'))
let displayServer
let runner

try {
  for (const command of ['pdfinfo', 'pdftotext', 'pdftocairo']) {
    const result = spawnSync(command, ['-v'], { encoding: 'utf8' })
    assert.equal(result.status, 0, `请先安装 Poppler 工具（缺少 ${command}）：${result.error?.message ?? result.stderr}`)
  }

  let display = process.env.DISPLAY
  if (process.platform === 'linux' && !display) {
    displayServer = spawn('Xvfb', ['-displayfd', '3', '-screen', '0', '1920x1080x24', '-nolisten', 'tcp'], {
      stdio: ['ignore', 'ignore', 'pipe', 'pipe']
    })
    let displayErrors = ''
    displayServer.stderr.on('data', chunk => { displayErrors += chunk.toString() })
    const [displayNumber] = await Promise.race([
      once(displayServer.stdio[3], 'data'),
      once(displayServer, 'exit').then(() => { throw new Error(`Xvfb 提前退出：${displayErrors}`) }),
      delay(10_000).then(() => { throw new Error('Xvfb 未能在 10 秒内启动，请检查本地显示环境。') })
    ])
    assert.match(displayNumber.toString().trim(), /^\d+$/, 'Xvfb 未返回有效显示编号。')
    display = `:${displayNumber.toString().trim()}`
  }

  const reservation = createServer()
  reservation.listen(0, '127.0.0.1')
  await once(reservation, 'listening')
  const address = reservation.address()
  assert.ok(address && typeof address === 'object', '无法预留本地应用端口。')
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))

  console.log(`[PDF 烟测] 启动真实应用，使用隔离浏览器完成原生另存为；端口：${address.port}`)
  runner = spawn(process.execPath, [
    join(workspace, 'node_modules/@playwright/test/cli.js'),
    'test', join(workspace, 'e2e/dashboard-pdf-export.spec.ts'),
    `--config=${join(workspace, 'playwright.config.ts')}`, '--workers=1', '--reporter=list',
    `--output=${join(evidenceRoot, 'results')}`
  ], {
    cwd: evidenceRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      ...(display ? { DISPLAY: display } : {}),
      METRICDECK_TEST_PORT: String(address.port),
      METRICDECK_TEST_PREVIEW: '0',
      METRICDECK_PDF_NATIVE_OUTPUT: evidenceRoot
    }
  })
  const [exitCode, signal] = await once(runner, 'exit')
  assert.equal(exitCode, 0, `PDF 原生导出烟测失败（退出码 ${exitCode}，信号 ${signal ?? '无'}）。`)
  console.log('[PDF 烟测] 真实页面另存为、PDF 解析、指标文字、图表矢量及渲染图检查全部通过。')
} finally {
  await stop(runner)
  await stop(displayServer)
  console.log(`[PDF 烟测] 独立复核证据：${evidenceRoot}`)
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
