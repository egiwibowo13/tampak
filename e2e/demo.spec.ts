/** `/demo` (K13): no account, and nothing goes to the server. */
import { expect, type Page, test } from '@playwright/test';
import { watch } from './support';

/** Requests that leave the app's own address. */
function outside(page: Page): string[] {
  const urls: string[] = [];
  page.context().on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== 'http://localhost:4173')
      urls.push(request.url());
  });
  return urls;
}

async function expectAnswers(page: Page) {
  await expect(page.getByText(/^Baris 1 sampai 50 dari/)).toBeVisible();
  await expect(page.getByText(/Menghitung|Memuat grafik|Belum bisa dihitung/)).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('img').first()).toBeVisible();
}

test('the demo shows a read only dashboard of sample data', async ({ page }) => {
  const problems = watch(page);
  const sent = outside(page);
  await page.goto('/demo');
  await expect(page.getByRole('heading', { level: 1, name: 'Penjualan harian' })).toBeVisible();
  await expectAnswers(page);
  await expect(page.getByRole('button', { name: 'Tambah baris' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Ubah / })).toHaveCount(0);

  await page.getByRole('combobox', { name: 'Pilih contoh' }).click();
  await page.getByRole('option', { name: 'Stok gudang' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Stok gudang' })).toBeVisible();
  await expect(page.getByText('Stok menipis').first()).toBeVisible();
  await expectAnswers(page);

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export Excel' }).click();
  // WebKit on Linux writes the space in a download name as an underscore.
  expect((await download).suggestedFilename()).toMatch(/^Stok[ _]gudang\.xlsx$/);

  expect(sent).toEqual([]);
  expect(problems).toEqual([]);
});

test('the demo fits a phone screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/demo');
  await expectAnswers(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});
