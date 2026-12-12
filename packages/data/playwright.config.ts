import { defineConfig, devices } from '@playwright/test';

const PORT = 8788;

export default defineConfig({
  testDir: 'uji',
  outputDir: 'test-results',
  forbidOnly: Boolean(process.env.CI),
  // Satu per satu, supaya angka waktu muat tidak saling mengganggu.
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
    command: `vite build -c uji/vite.config.ts && wrangler pages dev uji/dist --port ${PORT}`,
    env: { VITE_SUPABASE_URL: 'http://127.0.0.1:54321', WRANGLER_SEND_METRICS: 'false' },
    // Bukan `url`: di WSL, memeriksa port yang belum dipakai bisa menggantung dua menit.
    wait: { stdout: /Ready on http/ },
    timeout: 120_000,
  },
});
