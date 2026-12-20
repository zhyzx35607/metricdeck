import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const workspace = fileURLToPath(new URL('..', import.meta.url))
const artifactDirectory = process.env.METRICDECK_SMOKE_ARTIFACT_DIR
  ? resolve(workspace, process.env.METRICDECK_SMOKE_ARTIFACT_DIR)
  : await mkdtemp(join(tmpdir(), 'metricdeck-first-dashboard-'))
await mkdir(artifactDirectory, { recursive: true })
await Promise.all([
  rm(join(artifactDirectory, 'first-dashboard-browser-result.json'), { force: true }),
  rm(join(artifactDirectory, 'first-dashboard-process-result.json'), { force: true })
])

const reservation = createServer()
reservation.listen(0, '127.0.0.1')
await once(reservation, 'listening')
const address = reservation.address()
assert.ok(address && typeof address === 'object', '无法为首次看板烟测预留本地端口。')
await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()))

const managed = { vite: null, browser: null, runner: null }
const processResults = { vite: null, browser: null, runner: null }
const processExits = { vite: null, browser: null, runner: null }
let browserLaunch = null
let requestedSignal = null
let runnerExitCode = null
let runnerExitSignal = null
let cleanupPromise = null
const onSigterm = () => interrupt('SIGTERM')
const onSigint = () => interrupt('SIGINT')
process.on('SIGTERM', onSigterm)
process.on('SIGINT', onSigint)

console.log(`[首次看板烟测] 启动真实 Vite 应用，端口 ${address.port}。`)
console.log(`[首次看板烟测] 脱敏截图目录：${artifactDirectory}`)

try {
  managed.vite = spawn(process.execPath, [
    join(workspace, 'node_modules/vite/bin/vite.js'),
    '--host', '127.0.0.1', '--port', String(address.port), '--strictPort'
  ], {
    cwd: workspace,
    detached: process.platform !== 'win32',
    stdio: 'inherit'
  })
  trackProcess('vite', managed.vite)
  await waitForApplication(address.port, managed.vite)

  browserLaunch = chromium.launchServer({
    executablePath: process.env.METRICDECK_CHROMIUM_PATH,
    headless: true,
    timeout: 30_000
  })
  managed.browser = await browserLaunch
  trackProcess('browser', managed.browser.process())

  if (!requestedSignal) {
    managed.runner = spawn(process.execPath, [
      join(workspace, 'node_modules/@playwright/test/cli.js'),
      'test', join(workspace, 'e2e/first-dashboard.spec.ts'),
      `--config=${join(workspace, 'playwright.config.ts')}`,
      `--output=${join(artifactDirectory, 'playwright-results')}`,
      '--workers=1', '--reporter=list'
    ], {
      cwd: workspace,
      detached: process.platform !== 'win32',
      stdio: 'inherit',
      env: {
        ...process.env,
        METRICDECK_TEST_PORT: String(address.port),
        METRICDECK_TEST_PREVIEW: '0',
        METRICDECK_SMOKE_EXTERNAL_SERVERS: '1',
        METRICDECK_SMOKE_BROWSER_WS_ENDPOINT: managed.browser.wsEndpoint(),
        METRICDECK_SMOKE_ARTIFACT_DIR: artifactDirectory
      }
    })
    trackProcess('runner', managed.runner)
    const [exitCode, exitSignal] = await processExits.runner
    runnerExitCode = exitCode
    runnerExitSignal = exitSignal
  }
} catch (error) {
  console.error(`[首次看板烟测] 启动或执行失败：${error.message}`)
  runnerExitCode = runnerExitCode ?? 1
} finally {
  await ensureCleanup()
  const portReleased = await waitForPortRelease(address.port)
  const allProcessesReleased = Object.values(processResults).every(result => result === null || result.released)
  const result = {
    status: requestedSignal ? 'interrupted' : runnerExitCode === 0 && portReleased && allProcessesReleased ? 'passed' : 'failed',
    requestedSignal,
    runnerExitCode,
    runnerExitSignal,
    port: address.port,
    portReleased,
    allProcessesReleased,
    processes: processResults
  }
  await writeFile(join(artifactDirectory, 'first-dashboard-process-result.json'), `${JSON.stringify(result, null, 2)}\n`)
  process.off('SIGTERM', onSigterm)
  process.off('SIGINT', onSigint)

  assert.ok(portReleased, '首次看板烟测退出后本地端口仍被占用。')
  assert.ok(allProcessesReleased, '首次看板烟测退出后仍有受管应用、浏览器或测试进程运行。')
  if (requestedSignal) {
    process.exitCode = requestedSignal === 'SIGTERM' ? 143 : 130
    console.log(`[首次看板烟测] ${requestedSignal} 中断；应用、浏览器和 Playwright 已清理。`)
  } else {
    assert.equal(runnerExitCode, 0, `首次看板 Playwright 烟测失败（退出码 ${runnerExitCode}，信号 ${runnerExitSignal ?? '无'}）。`)
    console.log('[首次看板烟测] PASS；实际首页导入、指标计算、周期切换与图表断言全部通过。')
    console.log(`[首次看板烟测] 截图：${join(artifactDirectory, 'first-dashboard-default-30-days.png')}`)
    console.log(`[首次看板烟测] 截图：${join(artifactDirectory, 'first-dashboard-filtered-7-days.png')}`)
  }
}

function trackProcess(name, child) {
  processResults[name] = { pid: child.pid ?? null, released: false }
  processExits[name] = once(child, 'exit')
}

function interrupt(signal) {
  if (requestedSignal) return
  requestedSignal = signal
  void ensureCleanup()
}

function ensureCleanup() {
  if (!cleanupPromise) cleanupPromise = cleanupProcesses()
  return cleanupPromise
}

async function cleanupProcesses() {
  if (managed.runner) {
    await stopProcess('runner', managed.runner, requestedSignal ?? 'SIGINT', 10_000)
  }
  if (browserLaunch && !managed.browser) {
    managed.browser = await Promise.race([browserLaunch.catch(() => null), delay(35_000, null)])
    if (managed.browser) trackProcess('browser', managed.browser.process())
  }
  if (managed.browser) {
    await Promise.race([managed.browser.close().catch(() => {}), delay(2_000)])
    await stopProcess('browser', managed.browser.process(), 'SIGTERM', 2_000)
  }
  if (managed.vite) {
    await stopProcess('vite', managed.vite, 'SIGTERM', 2_000)
  }
}

async function stopProcess(name, child, initialSignal, graceMs) {
  const result = processResults[name]
  const exit = processExits[name]
  if (!child?.pid || !result || !exit) return
  signalProcess(child.pid, initialSignal)
  if (!await waitForProcessRelease(child.pid, graceMs, child)) {
    signalProcess(child.pid, 'SIGTERM')
    if (!await waitForProcessRelease(child.pid, 2_000, child)) {
      signalProcess(child.pid, 'SIGKILL')
      await waitForProcessRelease(child.pid, 2_000, child)
    }
  }
  await Promise.race([exit, delay(1_000)])
  result.released = await waitForProcessGroupRelease(child.pid)
}

function signalProcess(pid, signal) {
  try {
    if (process.platform === 'win32') {
      const result = spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' })
      if (result.error && result.error.code !== 'ESRCH') throw result.error
    } else {
      process.kill(-pid, signal)
    }
  } catch (error) {
    if (error.code !== 'ESRCH') throw error
  }
}

async function waitForProcessRelease(pid, timeoutMs, child) {
  for (let elapsed = 0; elapsed <= timeoutMs; elapsed += 100) {
    if (child && hasExited(child) && await waitForProcessGroupRelease(pid, 0)) return true
    if (await waitForProcessGroupRelease(pid, 0)) return true
    await delay(100)
  }
  return false
}

function hasExited(child) {
  return child.exitCode !== null || child.signalCode !== null
}

async function waitForProcessGroupRelease(pid, timeoutMs = 2_000) {
  if (!pid) return true
  if (process.platform === 'win32') {
    for (let elapsed = 0; elapsed <= timeoutMs; elapsed += 100) {
      try {
        process.kill(pid, 0)
      } catch (error) {
        if (error.code === 'ESRCH') return true
        throw error
      }
      await delay(100)
    }
    return false
  }
  for (let elapsed = 0; elapsed <= timeoutMs; elapsed += 100) {
    try {
      process.kill(-pid, 0)
    } catch (error) {
      if (error.code === 'ESRCH') return true
      throw error
    }
    await delay(100)
  }
  return false
}

async function waitForApplication(port, child) {
  for (let elapsed = 0; elapsed < 30_000; elapsed += 100) {
    if (hasExited(child)) throw new Error(`Vite 提前退出（${child.exitCode ?? child.signalCode}）。`)
    try {
      const response = await fetch(`http://127.0.0.1:${port}`)
      if (response.ok) return
    } catch {}
    await delay(100)
  }
  throw new Error('等待真实 Vite 首页启动超时。')
}

async function waitForPortRelease(port) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const available = await new Promise(resolve => {
      const probe = createServer()
      probe.once('error', () => resolve(false))
      probe.listen(port, '127.0.0.1', () => probe.close(error => resolve(!error)))
    })
    if (available) return true
    await delay(100)
  }
  return false
}
