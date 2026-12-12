import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { dashboardShareApi } from './scripts/dashboard-share-api.mjs'

export default defineConfig({
  base: './',
  plugins: [vue(), dashboardShareApi()],
  test: {
    environment: 'jsdom',
    globals: true,
    include: ['tests/**/*.spec.ts']
  }
})
