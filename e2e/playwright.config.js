const { defineConfig } = require('playwright/test')

module.exports = defineConfig({
  workers: 1,
  // On a CI runner the first page load sometimes loses the network (#222). A
  // test that passes only on the second try is listed as flaky.
  retries: process.env.CI ? 1 : 0,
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
