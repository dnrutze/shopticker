// Playwright config: development tool only; the app (index.html) has no dependencies.
const { defineConfig } = require('@playwright/test');

const PORT = 8002;

module.exports = defineConfig({
  testDir: './tests',
  fullyParallel: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  expect: { timeout: 5000 },
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    viewport: { width: 393, height: 852 }, // iPhone 14 Pro
    hasTouch: true,
    actionTimeout: 5000,
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
  webServer: {
    command: `python3 -m http.server ${PORT} --bind 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/index.html`,
    reuseExistingServer: false,
  },
});
