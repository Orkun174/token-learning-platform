const { defineConfig } = require('playwright/test')

module.exports = defineConfig({
  workers: 1,
  reporter: [['list'], ['junit', { outputFile: 'reports/browser.xml' }]],
  outputDir: 'reports/results',
  use: {
    channel: process.env.E2E_BROWSER_CHANNEL || undefined,
    baseURL: 'https://127.0.0.1:8443',
    ignoreHTTPSErrors: true,
    timezoneId: 'UTC',
    screenshot: 'only-on-failure',
  },
})
