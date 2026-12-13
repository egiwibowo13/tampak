/** Shared steps. They need the local Supabase stack. */
import { expect, type Page } from '@playwright/test';

export const PASSWORD = 'password-for-tests';
export const newEmail = () => `${crypto.randomUUID()}@test.test`;

/** Page errors and CSP violations, which must stay empty. */
export function watch(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => {
    if (/Content.Security.Policy/i.test(m.text())) problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

export async function enter(page: Page, mode: 'Daftar' | 'Masuk', email: string) {
  await page.goto('/masuk');
  if (mode === 'Daftar')
    await page.getByRole('button', { name: 'Belum punya akun? Daftar' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata sandi').fill(PASSWORD);
  await page.getByRole('button', { name: mode, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Menu akun' })).toBeVisible();
}

/** From the upload screen to a saved dashboard, accepting what the check screen proposes. */
export async function upload(page: Page, path: string) {
  await page.goto('/upload');
  await page.locator('input[type=file]').setInputFiles(path);
  await page.getByRole('button', { name: 'Lanjut cek data' }).click();
  await page.getByRole('button', { name: 'Konfirmasi dan buat dashboard' }).click();
  await expect(page).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
}
