import { defineConfig, devices, type PlaywrightTestConfig } from '@playwright/test'

import { e2ePort } from './tests/e2ePort'
import { assertUnderTestLock } from './tests/testLockGuard'

// One test run at a time on this machine (#224, ADR 0027): use `pnpm test:e2e`.
assertUnderTestLock(process.env, 'playwright')

// One preview server per checkout, so parallel worktrees never test each other's
// build (#111).
const PORT = e2ePort(import.meta.dirname, process.env)
const BASE_URL = `http://localhost:${PORT}`

/**
 * The pages are 3D, so the suite draws them on the Mac's GPU (#398). Playwright's default
 * headless shell draws WebGL in software (SwiftShader), on the CPU. `channel: 'chromium'`
 * runs the full browser headless, which can reach Metal. `gpu.spec.ts` fails if the
 * suite ever falls back to software drawing. Elsewhere there is no Metal: keep the default.
 */
const ON_THE_GPU: NonNullable<PlaywrightTestConfig['use']> =
  process.platform === 'darwin'
    ? {
        channel: 'chromium',
        launchOptions: { args: ['--use-angle=metal', '--enable-gpu'] },
      }
    : {}

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: process.env['CI'] ? 1 : undefined,
  reporter: 'html',
  use: {
    baseURL: BASE_URL,
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], ...ON_THE_GPU },
      testIgnore: '**/mobile.spec.ts',
    },
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 5'], ...ON_THE_GPU },
      testMatch: '**/mobile.spec.ts',
    },
  ],
  webServer: {
    command: `pnpm build && pnpm preview --port ${PORT} --strictPort`,
    url: BASE_URL,
    reuseExistingServer: !process.env['CI'],
    timeout: 120_000,
  },
})
