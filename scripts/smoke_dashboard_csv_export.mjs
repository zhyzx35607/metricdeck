import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const artifactDirectory = await mkdtemp(join(tmpdir(), 'metricdeck-dashboard-csv-export-'))
console.log(`主看板 CSV 导出烟测产物保存在 ${artifactDirectory}`)

const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const { port } = listener.address()
const closed = once(listener, 'close')
listener.close()
await closed

const playwright = spawn(process.execPath, [
  'node_modules/@playwright/test/cli.js',
  'test', 'e2e/dashboard-csv-export.spec.ts',
  '--grep', 'dashboard-csv-export',
  '--reporter', 'list',
  '--output', artifactDirectory
], {
  cwd: workspace,
  env: { ...process.env, METRICDECK_TEST_PORT: String(port) },
  stdio: 'inherit'
})

const [code] = await once(playwright, 'close')
process.exitCode = code ?? 1
