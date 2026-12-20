import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, mkdtemp } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const help = `当前 CI 恢复浏览器烟测

用法
  node scripts/smoke-current-ci-recovery.mjs

  串行复用四个已有 Playwright 测试文件中的五个用例，覆盖真实 CSV 目标、公式、日期筛选、保存刷新、PNG 和 CSV 下载内容。

环境变量
  METRICDECK_SMOKE_ARTIFACT_DIR          产物目录，默认使用临时目录
  METRICDECK_TEST_PORT                   应用端口，默认预留随机端口
  METRICDECK_TEST_PREVIEW=1              使用已有构建的预览服务
  METRICDECK_SMOKE_EXTERNAL_SERVERS=1    复用外部应用服务，默认端口 5173
  METRICDECK_SMOKE_BROWSER_WS_ENDPOINT   复用现有 Playwright BrowserServer
  METRICDECK_CHROMIUM_PATH              指定 Chromium 可执行文件
`

const args = process.argv.slice(2)
if (args.length === 1 && ['--help', '-h'].includes(args[0])) {
  console.log(help)
} else if (args.length) {
  console.error(help)
  process.exitCode = 1
} else {
  await runSmoke()
}

async function runSmoke() {
  const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
    ? resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR)
    : await mkdtemp(join(tmpdir(), 'metricdeck-current-ci-recovery-'))
  await mkdir(artifactDirectory, { recursive: true })

  let testPort = process.env.METRICDECK_TEST_PORT
  if (!testPort && process.env.METRICDECK_SMOKE_EXTERNAL_SERVERS === '1') testPort = '5173'
  if (!testPort) {
    const listener = createServer().listen(0, '127.0.0.1')
    await once(listener, 'listening')
    testPort = String(listener.address().port)
    const closed = once(listener, 'close')
    listener.close()
    await closed
  }

  const testFiles = [
    'e2e/csv-metric-targets.spec.ts',
    'e2e/formula-builder.spec.ts',
    'e2e/filtered-csv.spec.ts',
    'e2e/dashboard-csv-export.spec.ts'
  ]
  const testTitles = [
    '真实 CSV 的目标设置、保存刷新与折线/柱状图 PNG 保持一致',
    '零目标使用最新有效值，当前范围暂无数据时保留目标线',
    'creates, previews, saves, places, and reloads a derived revenue metric',
    '按最近 7 天和渠道筛选销售记录，下载并核对明细 CSV',
    'dashboard-csv-export downloads current filtered KPI and derived observations'
  ]
  console.log('当前 CI 恢复烟测将串行运行四个测试文件中的五个用例，覆盖目标、公式和两类 CSV 导出。')
  console.log(`应用端口为 ${testPort}，烟测产物保存在 ${artifactDirectory}`)

  const playwright = spawn(process.execPath, [
    join(workspace, 'node_modules/@playwright/test/cli.js'),
    'test', ...testFiles,
    '--config', join(workspace, 'playwright.config.ts'),
    '--grep', testTitles.map(title => `${title}$`).join('|'),
    '--workers', '1',
    '--reporter', 'list',
    '--output', artifactDirectory
  ], {
    cwd: workspace,
    env: { ...process.env, METRICDECK_TEST_PORT: testPort, METRICDECK_SMOKE_ARTIFACT_DIR: artifactDirectory },
    stdio: 'inherit'
  })

  const onSigint = () => playwright.kill('SIGINT')
  const onSigterm = () => playwright.kill('SIGTERM')
  process.once('SIGINT', onSigint)
  process.once('SIGTERM', onSigterm)
  try {
    const [code] = await once(playwright, 'close')
    process.exitCode = code ?? 1
    if (process.exitCode !== 0) console.error('当前 CI 恢复烟测失败，请查看上述 Playwright 输出与产物。')
  } finally {
    process.off('SIGINT', onSigint)
    process.off('SIGTERM', onSigterm)
  }
}
