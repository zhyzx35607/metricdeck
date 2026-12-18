import { chromium, expect, test as base, type BrowserContext, type Page } from '@playwright/test'
import { mkdir, mkdtemp, readdir, rm, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'

const nativePdfDirectory = process.env.METRICDECK_PDF_NATIVE_OUTPUT

if (nativePdfDirectory && !isAbsolute(nativePdfDirectory)) {
  throw new Error('METRICDECK_PDF_NATIVE_OUTPUT 必须是绝对路径')
}

const browserTest = nativePdfDirectory ? base.extend({
  context: async ({ baseURL, viewport, launchOptions }, use) => {
    await mkdir(nativePdfDirectory, { recursive: true })
    const profileDirectory = await mkdtemp(join(nativePdfDirectory, 'chromium-profile-'))
    let context: BrowserContext | undefined
    try {
      await mkdir(join(profileDirectory, 'Default'))
      await writeFile(join(profileDirectory, 'Default', 'Preferences'), JSON.stringify({
        printing: {
          print_preview_sticky_settings: {
            appState: JSON.stringify({
              version: 2,
              selectedDestinationId: 'Save as PDF',
              recentDestinations: [{ id: 'Save as PDF', origin: 'local', account: '' }],
              isHeaderFooterEnabled: false,
              isCssBackgroundEnabled: true,
              isLandscapeEnabled: false,
              mediaSize: {
                name: 'ISO_A4',
                custom_display_name: 'A4',
                height_microns: 297000,
                width_microns: 210000
              }
            })
          }
        },
        savefile: { default_directory: nativePdfDirectory }
      }))
      context = await chromium.launchPersistentContext(profileDirectory, {
        ...launchOptions,
        env: { ...process.env, ...launchOptions.env, TMPDIR: '.' },
        headless: false,
        baseURL,
        viewport,
        args: [...(launchOptions.args ?? []), '--kiosk-printing']
      })
      await use(context)
    } finally {
      try {
        await context?.close()
      } finally {
        await rm(profileDirectory, { recursive: true, force: true })
      }
    }
  }
}) : base

export const test = browserTest.extend<{
  nativePdfDirectory: string | undefined
  runtimeErrors: string[]
}>({
  nativePdfDirectory: async ({}, use) => {
    await use(nativePdfDirectory)
  },
  runtimeErrors: [async ({ context }, use) => {
    const errors: string[] = []
    const monitorPage = (page: Page) => {
      page.on('console', message => {
        if (message.type() === 'error') errors.push(`控制台错误：${message.text()}`)
      })
      page.on('pageerror', error => errors.push(`页面异常：${error.message}`))
      page.on('response', response => {
        if (response.status() >= 500) errors.push(`HTTP ${response.status()}：${response.url()}`)
      })
      page.on('crash', () => errors.push(`页面崩溃：${page.url()}`))
    }
    context.pages().forEach(monitorPage)
    context.on('page', monitorPage)
    const monitorContextClose = () => errors.push('浏览器上下文意外关闭')
    context.on('close', monitorContextClose)
    try {
      await use(errors)
    } finally {
      context.off('page', monitorPage)
      context.off('close', monitorContextClose)
      expect(errors, '页面不应出现控制台错误、未捕获异常、HTTP 5xx 或崩溃').toEqual([])
    }
  }, { auto: true }]
})

export async function waitForNativePdf(directory: string, previousNames: string[]): Promise<string> {
  const previous = new Set(previousNames)
  let pdfPath = ''
  let previousSize = -1
  let stableReads = 0
  await expect.poll(async () => {
    const candidates = (await readdir(directory, { withFileTypes: true }))
      .filter(entry => entry.isFile() && /\.pdf$/i.test(entry.name) && !previous.has(entry.name))
    if (candidates.length !== 1) {
      stableReads = 0
      return `新增 PDF 数量：${candidates.length}`
    }
    const candidatePath = join(directory, candidates[0]!.name)
    const candidateSize = (await stat(candidatePath)).size
    stableReads = candidatePath === pdfPath && candidateSize === previousSize ? stableReads + 1 : 0
    pdfPath = candidatePath
    previousSize = candidateSize
    return candidateSize > 1000 && stableReads >= 2 ? '原生 PDF 已完整保存' : `PDF 尚未稳定：${candidateSize} 字节`
  }, {
    message: '等待真实打印按钮通过 Chromium「另存为 PDF」生成唯一、稳定的文件',
    timeout: 60_000,
    intervals: [250, 500, 1000]
  }).toBe('原生 PDF 已完整保存')
  return pdfPath
}

export { expect }
