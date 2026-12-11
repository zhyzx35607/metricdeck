import { defineConfig, devices } from '@playwright/test'

const chromiumExecutable = process.env.METRICDECK_CHROMIUM_PATH
const testPort = process.env.METRICDECK_TEST_PORT ?? '5173'
const serverCommand = process.env.METRICDECK_TEST_PREVIEW === '1' ? 'preview' : 'dev'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${testPort}`,
    ...devices['Desktop Chrome'],
    viewport: { width: 1920, height: 1080 },
    launchOptions: chromiumExecutable ? { executablePath: chromiumExecutable } : {},
    trace: 'retain-on-failure'
  },
  webServer: { command: `npm run ${serverCommand} -- --host 127.0.0.1 --port ${testPort} --strictPort`, url: `http://127.0.0.1:${testPort}`, reuseExistingServer: false, timeout: 120000 }
})
