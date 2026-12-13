/** Gate 2: the sample and the messy file of every official template become a dashboard. */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { enter, newEmail, upload, watch } from './support';

const TEMPLATES = [
  ['daily-sales', 'Omzet'],
  ['branch-sales', 'Capaian target'],
  ['warehouse-stock', 'Stok menipis'],
  ['stock-in-out', 'Barang keluar'],
  ['cash-flow', 'Saldo'],
  ['attendance', 'Persentase hadir'],
  ['menu-sales', 'Porsi terjual'],
  ['tuition-payments', 'Tunggakan'],
] as const;

for (const [id, card] of TEMPLATES) {
  test(`template ${id}: both files become a dashboard`, async ({ page }) => {
    const problems = watch(page);
    const { rows } = JSON.parse(readFileSync(`fixtures/${id}-messy.totals.json`, 'utf8')) as {
      rows: number;
    };
    await enter(page, 'Daftar', newEmail());

    for (const path of [`packages/templates/samples/${id}.xlsx`, `fixtures/${id}-messy.xlsx`]) {
      await upload(page, path);
      await expect(page.getByText(card).first()).toBeVisible();
      // Every card and chart has an answer, and the table holds exactly the data rows.
      await expect(page.getByText(/Menghitung|Memuat grafik|Belum bisa dihitung/)).toHaveCount(0);
      await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
      await expect(page.getByRole('img').first()).toBeVisible();
      await expect(
        page.getByText(new RegExp(`dari ${rows.toLocaleString('id-ID')}$`)),
      ).toBeVisible();
    }
    expect(problems).toEqual([]);
  });
}

test('the period filter narrows cards and table to one month', async ({ page }) => {
  await enter(page, 'Daftar', newEmail());
  await upload(page, 'packages/templates/samples/daily-sales.xlsx');
  const count = page.getByText(/^Baris 1 sampai 50 dari/);
  const all = (await count.textContent()) ?? '';
  await page.getByRole('combobox', { name: 'Periode' }).click();
  await page.getByRole('option', { name: 'Oktober 2026' }).click();
  await expect(count).not.toHaveText(all);
  await expect(page.getByText('Omzet Oktober 2026', { exact: true })).toBeVisible();
});
