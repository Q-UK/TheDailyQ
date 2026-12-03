import { defineConfig, devices } from '@playwright/test';

// Runs against the local stack (Vite + Functions host + SWA emulator on :4280).
// The emulator's mock login stands in for Entra, so tests can sign in as anyone.
const isCI = !!process.env.CI;

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:4280',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'npm run dev',
    cwd: '..',
    url: 'http://localhost:4280',
    reuseExistingServer: !isCI,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
    // Freeze the API clock on launch day so tests always have puzzle #1.
    // (Locally an already-running `npm run dev` is reused; tests read the puzzle number from the API.)
    env: { TEST_NOW: '2026-12-14T09:00:00Z' },
  },
});
