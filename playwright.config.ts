import { defineConfig, devices } from '@playwright/test';

// Browser tests of the built site (`npm run e2e`). They run against `vite preview`, so the production bundle, its
// Content-Security-Policy and the service worker are what is tested. See docs/plans/step-17-browser-tests.md.
const PORT = 4173;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://localhost:${PORT}`,
    // A service worker would answer requests before the tests can watch them; only the offline test allows it.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npm run build && npm run preview -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
