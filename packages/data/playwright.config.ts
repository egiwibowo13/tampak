import { defineConfig, devices } from '@playwright/test';

const PORT = 8788;

export default defineConfig({
  testDir: 'browser-tests',
  outputDir: 'test-results',
  forbidOnly: Boolean(process.env.CI),
  // One at a time, so load timings do not interfere with each other.
  workers: 1,
  timeout: 90_000,
  reporter: 'list',
  use: { baseURL: `http://localhost:${PORT}` },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: `vite build -c browser-tests/vite.config.ts && wrangler pages dev browser-tests/dist --port ${PORT}`,
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', WRANGLER_SEND_METRICS: 'false' },
    // Not `url`: on WSL, checking a port that is not in use yet can hang for two minutes.
    wait: { stdout: /Ready on http/ },
    timeout: 120_000,
  },
});
