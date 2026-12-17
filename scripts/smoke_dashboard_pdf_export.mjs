import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

for (const command of ['pdfinfo', 'pdftotext', 'pdftocairo']) {
  const { error, status, stderr } = spawnSync(command, ['-v'], { encoding: 'utf8' })
  if (error?.code === 'ENOENT') {
    throw new Error(`找不到 ${command}，请安装 Poppler 命令行工具（Ubuntu 为 poppler-utils）。`)
  }
  if (error) throw error
  if (status !== 0) throw new Error(`${command} -v 运行失败（退出码 ${status}）\n${stderr}`)
}

const workspace = fileURLToPath(new URL('..', import.meta.url))
const artifactRoot = resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR || tmpdir())
await mkdir(artifactRoot, { recursive: true })
const artifactDirectory = await mkdtemp(join(artifactRoot, 'metricdeck-dashboard-pdf-'))
console.log(`主看板 PDF 导出烟测产物保存在 ${artifactDirectory}`)

const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const { port } = listener.address()
const closed = once(listener, 'close')
listener.close()
await closed

const playwright = spawn(process.execPath, [
  'node_modules/@playwright/test/cli.js',
  'test', 'e2e/dashboard-pdf-export.spec.ts',
  '--reporter', 'list,json',
  '--output', join(artifactDirectory, 'test-results')
], {
  cwd: workspace,
  env: {
    ...process.env,
    METRICDECK_TEST_PORT: String(port),
    METRICDECK_TEST_PREVIEW: '1',
    PLAYWRIGHT_JSON_OUTPUT_FILE: join(artifactDirectory, 'playwright-report.json')
  },
  stdio: 'inherit'
})

process.once('SIGTERM', () => {
  process.exitCode = 143
  playwright.kill('SIGINT')
})

const [code] = await once(playwright, 'close')
process.exitCode ??= code ?? 1
