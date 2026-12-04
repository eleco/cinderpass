import { defineConfig, devices } from '@playwright/test';

// Browser tests: a real Chromium drives the site the way people use it.
//   npm run test:e2e                                     (local preview; started if not running)
//   BASE_URL=https://www.cinderpass.com npm run test:e2e (production)
// Both use a real database: the preview uses whatever .dev.vars points at. Every secret
// the tests create is opened or deleted before they finish.
const baseURL = process.env.BASE_URL ?? 'http://localhost:8787';
const local = !process.env.BASE_URL;

export default defineConfig({
  testDir: './e2e',
  // Serial: the flows share per-IP rate limits, and passphrase derivation is CPU-heavy.
  workers: 1,
  // Generous: a test may wait out the per-minute rate limit (see submitCreate in the spec).
  timeout: 150_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? 'line' : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: local
    ? {
        command: 'npm run preview',
        url: baseURL,
        env: { APP_URL: baseURL },
        reuseExistingServer: true,
        timeout: 240_000,
      }
    : undefined,
});
