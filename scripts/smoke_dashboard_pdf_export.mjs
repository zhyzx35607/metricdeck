import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { constants } from 'node:fs'
import { access, mkdir, mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const chromiumExecutable = process.env.METRICDECK_CHROMIUM_PATH
  ? resolve(workspace, process.env.METRICDECK_CHROMIUM_PATH)
  : chromium.executablePath()

try {
  await access(chromiumExecutable, constants.X_OK)
} catch {
  throw new Error(`找不到可执行 Chromium：${chromiumExecutable}。设置 METRICDECK_CHROMIUM_PATH 指向已有浏览器，或先运行 npx playwright install chromium。此烟测不会自动下载浏览器。`)
}

try {
  await access(join(workspace, 'dist', 'index.html'), constants.R_OK)
} catch {
  throw new Error('找不到生产构建，请先运行 npm run build，或直接运行 npm run smoke:dashboard-pdf。')
}

for (const command of ['pdfinfo', 'pdftotext', 'pdftocairo']) {
  const { error, status, stderr } = spawnSync(command, ['-v'], { encoding: 'utf8' })
  if (error?.code === 'ENOENT') {
    throw new Error(`找不到 ${command}，请安装 Poppler 命令行工具（Ubuntu 为 poppler-utils）。`)
  }
  if (error) throw error
  if (status !== 0) throw new Error(`${command} -v 运行失败（退出码 ${status}）\n${stderr}`)
}

const artifactRoot = resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR || tmpdir())
await mkdir(artifactRoot, { recursive: true })
const artifactDirectory = await mkdtemp(join(artifactRoot, 'metricdeck-dashboard-pdf-'))
console.log(`主看板 PDF 导出烟测产物保存在 ${artifactDirectory}`)
console.log(`使用已有 Chromium：${chromiumExecutable}`)

const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const { port } = listener.address()
const closed = once(listener, 'close')
listener.close()
await closed

const playwright = spawn(process.execPath, [
  join(workspace, 'node_modules/@playwright/test/cli.js'),
  'test', 'e2e/dashboard-pdf-export.spec.ts',
  '--workers', '1',
  '--reporter', 'list,json',
  '--output', join(artifactDirectory, 'test-results')
], {
  cwd: workspace,
  env: {
    ...process.env,
    METRICDECK_CHROMIUM_PATH: chromiumExecutable,
    METRICDECK_TEST_PORT: String(port),
    METRICDECK_TEST_PREVIEW: '1',
    PLAYWRIGHT_JSON_OUTPUT_FILE: join(artifactDirectory, 'playwright-report.json')
  },
  stdio: 'inherit'
})

const signalHandlers = new Map(['SIGINT', 'SIGTERM'].map(signal => {
  const handler = () => {
    process.exitCode = signal === 'SIGINT' ? 130 : 143
    playwright.kill('SIGINT')
  }
  process.once(signal, handler)
  return [signal, handler]
}))

try {
  const [code] = await once(playwright, 'close')
  process.exitCode ??= code ?? 1
} finally {
  for (const [signal, handler] of signalHandlers) process.removeListener(signal, handler)
}
