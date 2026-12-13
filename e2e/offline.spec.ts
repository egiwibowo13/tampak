/** 3.6: an opened dashboard can be read without internet, and the copy goes away on sign out. */
import { expect, type Page, test } from '@playwright/test';
import { enter, newEmail, upload, watch } from './support';

const copies = (page: Page) =>
  page.evaluate(async () => (await caches.keys()).filter((n) => n.startsWith('tampak-user-')));

/** Waits until the service worker has the app and the data engine, and the dashboard is kept. */
async function kept(page: Page, id: string) {
  await expect
    .poll(
      () =>
        page.evaluate(async (dashboardId) => {
          const dashboard = await caches.match(
            `${location.origin}/__offline/dashboard/${dashboardId}`,
          );
          const engine = await (await caches.open('tampak-engine')).keys();
          return Boolean(navigator.serviceWorker.controller) && Boolean(dashboard) && engine.length;
        }, id),
      { timeout: 60_000 },
    )
    .toBe(2);
}

async function openOfflineReady(page: Page) {
  await enter(page, 'Daftar', newEmail());
  await page.evaluate(() => navigator.serviceWorker.ready);
  await upload(page, 'packages/templates/samples/daily-sales.xlsx');
  const id = page.url().split('/').pop() as string;
  await expect(page.getByText(/^Baris 1 sampai 50 dari/)).toBeVisible();
  await kept(page, id);
  return id;
}

async function expectReadOnly(page: Page) {
  await expect(page.getByText(/^Baris 1 sampai 50 dari/)).toBeVisible();
  await expect(page.getByText(/Menghitung|Memuat grafik|Belum bisa dihitung/)).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  await expect(page.getByText('Sedang offline, data hanya bisa dibaca.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tambah baris' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Ubah / })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ganti data' })).toHaveCount(0);
}

test('a kept dashboard is readable offline and editable again online', async ({
  page,
  context,
}) => {
  const problems = watch(page);
  const id = await openOfflineReady(page);

  await context.setOffline(true);
  await page.reload();
  await expectReadOnly(page);

  await page.getByRole('link', { name: 'Dashboard saya' }).first().click();
  await expect(page.getByRole('link', { name: 'daily-sales' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Hapus dashboard/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Upload file Excel' })).toHaveCount(0);

  await context.setOffline(false);
  // Playwright's Firefox does not send this event for a page that was loaded while offline.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByRole('link', { name: 'Upload file Excel' })).toBeVisible();
  await page.goto(`/d/${id}`);
  await expect(page.getByRole('button', { name: 'Tambah baris' })).toBeVisible();
  expect(problems).toEqual([]);
});

test('an old session still opens the copy offline, and signing out removes it', async ({
  page,
  context,
}) => {
  await openOfflineReady(page);
  expect(await copies(page)).toHaveLength(1);
  // The access token has run out and cannot be renewed without internet.
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage).filter((k) => k.startsWith('sb-'))) {
      const session = JSON.parse(localStorage.getItem(key) as string);
      localStorage.setItem(key, JSON.stringify({ ...session, expires_at: 1 }));
    }
  });
  await context.setOffline(true);
  await page.reload();
  await expectReadOnly(page);

  await page.getByRole('button', { name: 'Menu akun' }).click();
  await page.getByRole('button', { name: 'Keluar' }).click();
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible();
  expect(await copies(page)).toEqual([]);

  await context.setOffline(false);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible();
});

test('another account on the same browser gets nothing of the first', async ({ page }) => {
  const id = await openOfflineReady(page);
  await page.getByRole('button', { name: 'Menu akun' }).click();
  await page.getByRole('button', { name: 'Keluar' }).click();
  await expect(page.getByRole('heading', { name: 'Masuk' })).toBeVisible();
  await enter(page, 'Daftar', newEmail());
  expect(await copies(page)).toEqual([]);
  await page.goto(`/d/${id}`);
  await expect(page.getByRole('main').getByRole('alert')).toContainText('tidak ditemukan');
});
