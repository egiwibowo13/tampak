/** Gate 1: needs the local Supabase stack. */
import { type Browser, expect, type Page, test } from '@playwright/test';

async function openPage(browser: Browser): Promise<{ page: Page; problems: string[] }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('console', (m) => {
    if (/Content.Security.Policy/i.test(m.text())) problems.push(m.text());
  });
  page.on('pageerror', (e) => problems.push(e.message));
  return { page, problems };
}

async function enter(page: Page, mode: 'Daftar' | 'Masuk', email: string, password: string) {
  await page.goto('/masuk');
  if (mode === 'Daftar')
    await page.getByRole('button', { name: 'Belum punya akun? Daftar' }).click();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata sandi').fill(password);
  await page.getByRole('button', { name: mode, exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Dashboard saya' })).toBeVisible();
}

const newEmail = () => `${crypto.randomUUID()}@test.test`;
const PASSWORD = 'password-for-tests';

test('a visitor without an account is sent to the sign in page', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/masuk$/);
  await page.goto('/d/11111111-1111-4111-8111-111111111111');
  await expect(page).toHaveURL(/\/masuk$/);
});

test('data of user A survives another browser, and user B cannot see it', async ({ browser }) => {
  const emailA = newEmail();

  const first = await openPage(browser);
  await enter(first.page, 'Daftar', emailA, PASSWORD);
  await expect(first.page.getByText('Belum ada dashboard')).toBeVisible();
  await first.page.locator('input[type=file]').setInputFiles('fixtures/clean-sales.xlsx');
  await expect(first.page).toHaveURL(/\/d\/[0-9a-f-]{36}$/);
  await expect(first.page.getByRole('heading', { name: 'clean-sales' })).toBeVisible();
  const firstRow = first.page.getByRole('row').nth(1);
  await expect(firstRow).toBeVisible();
  const content = (await firstRow.textContent()) ?? '';
  const url = first.page.url();
  expect(first.problems).toEqual([]);
  await first.page.context().close();

  const second = await openPage(browser);
  await enter(second.page, 'Masuk', emailA, PASSWORD);
  await second.page.getByRole('link', { name: 'clean-sales' }).click();
  await expect(second.page.getByRole('row').nth(1)).toHaveText(content);
  await second.page.getByRole('button', { name: 'Keluar' }).click();
  await expect(second.page).toHaveURL(/\/masuk$/);
  await second.page.goto(url);
  await expect(second.page).toHaveURL(/\/masuk$/);
  expect(second.problems).toEqual([]);

  // Same browser as A, after signing out: nothing of A may be left.
  await enter(second.page, 'Daftar', newEmail(), PASSWORD);
  await expect(second.page.getByText('Belum ada dashboard')).toBeVisible();
  await second.page.goto(url);
  await expect(second.page.getByText('Dashboard ini tidak ditemukan')).toBeVisible();
  await expect(second.page.getByRole('row')).toHaveCount(0);
  await second.page.context().close();
});
