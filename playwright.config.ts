import { defineConfig, devices } from '@playwright/test'

const chromiumExecutable = process.env.METRICDECK_CHROMIUM_PATH || '/data/goal-tmp/chromium'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:5173', ...devices['Desktop Chrome'], viewport: {width:1920,height:1080}, launchOptions: { executablePath: chromiumExecutable } },
  webServer: { command: 'npm run dev -- --host 127.0.0.1 --port 5173', url: 'http://127.0.0.1:5173', reuseExistingServer: true, timeout: 30000 }
})
