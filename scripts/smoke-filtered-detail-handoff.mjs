import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  ? process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  : await mkdtemp(join(tmpdir(), 'metricdeck-filtered-detail-handoff-'))
await mkdir(artifactDirectory, { recursive: true })
console.log(`看板筛选与指标详情交接烟测产物保存在 ${artifactDirectory}`)

const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const { port } = listener.address()
const closed = once(listener, 'close')
listener.close()
await closed

const playwright = spawn(process.execPath, [
  'node_modules/@playwright/test/cli.js',
  'test', 'e2e/filtered-csv.spec.ts',
  '--grep', '指标详情继承看板日期筛选',
  '--reporter', 'list',
  '--output', artifactDirectory
], {
  cwd: workspace,
  env: { ...process.env, METRICDECK_TEST_PORT: String(port) },
  stdio: 'inherit'
})

const [code] = await once(playwright, 'close')
process.exitCode = code ?? 1
