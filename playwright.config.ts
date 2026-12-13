import { execFileSync } from 'node:child_process';
import { defineConfig, devices } from '@playwright/test';

/**
 * The address and publishable key of the local stack. Empty when it is not running: the smoke test
 * still passes, the tests with accounts fail.
 */
function localSupabase(): Record<string, string> {
  if (process.env.VITE_SUPABASE_URL) return {};
  try {
    const status = execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'env'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const read = (name: string) => new RegExp(`^${name}="(.*)"$`, 'm').exec(status)?.[1] ?? '';
    return {
      VITE_SUPABASE_URL: read('API_URL'),
      VITE_SUPABASE_PUBLISHABLE_KEY: read('PUBLISHABLE_KEY'),
    };
  } catch {
    return {};
  }
}

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  // Three browsers against one local stack, and each loads the data engine.
  workers: 3,
  timeout: 90_000,
  expect: { timeout: 30_000 },
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure', locale: 'id-ID' },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
  webServer: {
    command: 'pnpm --filter @tampak/web build && pnpm --filter @tampak/web preview --port 4173',
    env: localSupabase(),
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
