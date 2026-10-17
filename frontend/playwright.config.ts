import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests.
 *
 * These run against a **live** stack — the backend on :8010 and the Vite dev
 * server on :5173 (see `docs/RUNNING.md`). Vitest only picks up `src/**`, so
 * specs here never collide with unit tests.
 *
 *   npm run e2e            # headless
 *   npm run e2e -- --ui    # interactive
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
})
