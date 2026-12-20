import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  ? resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR)
  : await mkdtemp(join(tmpdir(), 'metricdeck-first-dashboard-'))
await mkdir(artifactDirectory, { recursive: true })

const reservation = createServer()
reservation.listen(0, '127.0.0.1')
await once(reservation, 'listening')
const address = reservation.address()
assert.ok(address && typeof address === 'object', '无法为首次看板烟测预留本地端口。')
await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))

console.log(`[首次看板烟测] 启动真实 Vite dev 应用，端口 ${address.port}。`)
console.log(`[首次看板烟测] 脱敏截图目录：${artifactDirectory}`)
const runner = spawn(process.execPath, [
  join(workspace, 'node_modules/@playwright/test/cli.js'),
  'test', join(workspace, 'e2e/first-dashboard.spec.ts'),
  `--config=${join(workspace, 'playwright.config.ts')}`,
  `--output=${join(artifactDirectory, 'playwright-results')}`,
  '--workers=1', '--reporter=list'
], {
  cwd: workspace,
  stdio: 'inherit',
  env: {
    ...process.env,
    METRICDECK_TEST_PORT: String(address.port),
    METRICDECK_TEST_PREVIEW: '0',
    METRICDECK_SMOKE_ARTIFACT_DIR: artifactDirectory
  }
})

try {
  const [exitCode, signal] = await once(runner, 'exit')
  assert.equal(exitCode, 0, `首次看板 Playwright 烟测失败（退出码 ${exitCode}，信号 ${signal ?? '无'}）。`)
  console.log('[首次看板烟测] PASS；实际首页导入、指标计算、周期切换与图表断言全部通过。')
  console.log(`[首次看板烟测] 截图：${join(artifactDirectory, 'first-dashboard-default-30-days.png')}`)
  console.log(`[首次看板烟测] 截图：${join(artifactDirectory, 'first-dashboard-filtered-7-days.png')}`)
} finally {
  await stop(runner)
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
