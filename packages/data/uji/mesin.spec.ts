import { createServer, type Server } from 'node:http';
import { expect, type Page, test } from '@playwright/test';
import aset from '../aset-duckdb.json' with { type: 'json' };
import type {} from './halaman/utama';
import { ORIGIN_LAIN } from './vite.config';

const GALAT_UNDUH = {
  kode: 'mesin_gagal_dimuat',
  pesan: 'Penghitung data gagal dimuat. Periksa koneksi internet, lalu coba lagi.',
};
const WASM = '**/duckdb-eh.wasm.gz';
const PARQUET = '**/parquet.duckdb_extension.wasm';

// Server di origin lain. Mencatat laporan CSP dari browser (termasuk dari worker DuckDB) dan
// permintaan yang lolos dari CSP.
let penerima: Server;
let laporan: string[] = [];
let lolos: string[] = [];
test.beforeAll(async () => {
  penerima = createServer((minta, jawab) => {
    if (minta.method === 'GET') {
      lolos.push(minta.url ?? '');
      jawab.writeHead(404, { 'Access-Control-Allow-Origin': '*' }).end();
      return;
    }
    let isi = '';
    minta.on('data', (d) => {
      isi += d;
    });
    minta.on('end', () => {
      const l = JSON.parse(isi || '{}')['csp-report'];
      if (l) laporan.push(`${l['violated-directive']} | ${l['blocked-uri']}`);
      jawab.writeHead(204).end();
    });
  });
  await new Promise<void>((siap) => penerima.listen(Number(new URL(ORIGIN_LAIN).port), siap));
});
test.afterAll(() => {
  penerima.closeAllConnections();
  penerima.close();
});

let keluar: string[];
test.beforeEach(({ context, baseURL }) => {
  laporan = [];
  lolos = [];
  keluar = [];
  context.on('request', (r) => {
    const { protocol, origin } = new URL(r.url());
    if (protocol.startsWith('http') && origin !== baseURL) keluar.push(r.url());
  });
});

const muat = (page: Page) => page.evaluate(() => window.uji.muat());
const pulangPergi = (page: Page, isi: string, sql: string, parameter: unknown[] = []) =>
  page.evaluate(([i, s, p]) => window.uji.pulangPergi(i, s, p), [isi, sql, parameter] as const);

/** Laporan CSP dikirim browser di belakang layar, jadi ditunggu sebentar. */
async function pelanggaran(page: Page): Promise<string[]> {
  await page.waitForTimeout(1000);
  const event = await page.evaluate(async () => [
    ...window.pelanggaran,
    ...(await window.uji.pelanggaran()),
  ]);
  return [...event, ...laporan];
}

test('tulis, baca, dan hitung Parquet tanpa melanggar CSP dan tanpa keluar origin', async ({
  page,
}) => {
  const jawaban = await page.goto('/');
  const csp = jawaban?.headers()['content-security-policy'] ?? '';
  expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval' https://challenges.cloudflare.com;");
  expect(csp).toContain("connect-src 'self' blob: http://127.0.0.1:54321;");
  expect(csp).not.toContain("'unsafe-eval'");

  await alurUtama(page);
  expect(keluar).toEqual([]);
  expect(await pelanggaran(page)).toEqual([]);
});

// Di WebKit, pelanggaran di dalam worker tidak terlihat. Halaman tanpa CSP menutup celah itu:
// permintaan yang seharusnya diblokir akan muncul di sini.
test('tanpa CSP pun tidak ada permintaan keluar origin', async ({ page }) => {
  expect((await page.goto('/tanpa-csp/'))?.headers()).not.toHaveProperty('content-security-policy');
  await alurUtama(page);
  expect(keluar).toEqual([]);
});

async function alurUtama(page: Page): Promise<void> {
  expect(await muat(page)).toEqual({ ms: expect.any(Number) });
  expect(await page.evaluate(() => window.uji.versi())).toEqual([
    { mesin: aset.versiMesin, parquet: aset.versiMesin, cara: 'REPOSITORY' },
  ]);

  const isi = `SELECT * FROM (VALUES
    (DATE '2026-11-01', 1500000, 2, 'Depok'),
    (DATE '2026-11-30', 2500000, 3, NULL),
    (DATE '2026-12-01', NULL,    0, 'Depok'),
    (DATE '2026-12-12', 750000,  0, 'Bogor')
  ) t(tanggal, "Total (Rp)", qty, "a""b")`;
  const sql = `
    SELECT strftime(date_trunc('month', tanggal), '%Y-%m') AS bulan,
           sum("Total (Rp)")::DOUBLE AS total,
           sum("Total (Rp)")::DOUBLE / nullif(sum(qty), 0)::DOUBLE AS rasio,
           count("a""b")::INTEGER AS terisi
    FROM 'baca.parquet' WHERE "Total (Rp)" IS NULL OR "Total (Rp)" > ?
    GROUP BY 1 ORDER BY 1`;
  expect(await pulangPergi(page, isi, sql, [1_000_000])).toEqual({
    tanda: 'PAR1PAR1',
    ukuran: expect.any(Number),
    msTulis: expect.any(Number),
    msHitung: expect.any(Number),
    hasil: [
      { bulan: '2026-11', total: 4_000_000, rasio: 800_000, terisi: 1 },
      { bulan: '2026-12', total: null, rasio: null, terisi: 1 },
    ],
  });

  const ringkas = `SELECT count(*)::INTEGER AS n, sum(x)::DOUBLE AS total FROM 'baca.parquet'`;
  const kosong = await pulangPergi(page, 'SELECT 1 AS x WHERE false', ringkas);
  expect(kosong.hasil).toEqual([{ n: 0, total: null }]);
  const satu = await pulangPergi(page, 'SELECT 7 AS x', ringkas);
  expect(satu.hasil).toEqual([{ n: 1, total: 7 }]);
}

test('file baru dengan nama yang sama tidak tercampur isi lama', async ({ page }) => {
  await page.goto('/');
  await muat(page);
  const jumlah = `SELECT sum(x)::DOUBLE AS n FROM 'baca.parquet'`;
  const hitung = async (isi: string) => (await pulangPergi(page, isi, jumlah)).hasil;
  // Dua yang pertama berukuran sama persis, jadi ukuran file tidak bisa jadi pembeda.
  expect(await hitung('SELECT 7 AS x')).toEqual([{ n: 7 }]);
  expect(await hitung('SELECT 9 AS x')).toEqual([{ n: 9 }]);
  expect(await hitung('SELECT i AS x FROM range(1000) t(i)')).toEqual([{ n: 499_500 }]);
  expect(await hitung('SELECT i * 2 AS x FROM range(3000) t(i)')).toEqual([{ n: 8_997_000 }]);
});

test('waktu muat pertama dan kedua', async ({ page }, info) => {
  await page.goto('/');
  const pertama = await muat(page);
  await page.reload();
  const kedua = await muat(page);
  expect(kedua).toEqual({ ms: expect.any(Number) });
  const data = await page.evaluate(() =>
    window.uji.pulangPergi(
      `SELECT i, i % 12 AS bulan, i * 1000 AS total, 'Cabang ' || i % 40 AS cabang
       FROM range(100000) t(i)`,
      `SELECT cabang, bulan, sum(total)::DOUBLE AS n FROM 'baca.parquet' GROUP BY 1, 2`,
    ),
  );
  process.stdout.write(
    `${info.project.name}: muat pertama ${pertama.ms} ms, kedua ${kedua.ms} ms; ` +
      `100 ribu baris ${data.ukuran} byte, tulis ${data.msTulis} ms, hitung ${data.msHitung} ms\n`,
  );
});

test('mesin hanya diunduh sekali walaupun diminta berkali kali', async ({ page, context }) => {
  const unduhan: string[] = [];
  context.on('request', (r) => {
    if (/^https?:\/\/[^/]+\/duckdb/.test(r.url())) unduhan.push(new URL(r.url()).pathname);
  });
  await page.goto('/');
  expect(await page.evaluate(() => window.uji.samaPersis())).toBe(true);
  await muat(page);
  expect(unduhan.sort()).toEqual([
    `/duckdb-ext/${aset.versiMesin}/wasm_eh/parquet.duckdb_extension.wasm`,
    `/duckdb/${aset.versiPaket}/duckdb-eh.wasm.gz`,
  ]);
});

test.describe('kegagalan unduh', () => {
  const kasus = {
    'mesin terputus': [WASM, 'putus'],
    'mesin 404': [WASM, { status: 404 }],
    'mesin diganti halaman HTML': [WASM, { contentType: 'text/html', body: '<!doctype html>' }],
    'mesin terpotong': [WASM, { body: Buffer.from('1f8b0800000000000203', 'hex') }],
    'parquet terputus': [PARQUET, 'putus'],
    'parquet 404': [PARQUET, { status: 404 }],
    'parquet diganti halaman HTML': [
      PARQUET,
      { contentType: 'text/html', body: '<!doctype html>' },
    ],
  } as const;

  for (const [nama, [alamat, balasan]] of Object.entries(kasus)) {
    test(`${nama}: galat yang jelas, lalu bisa dicoba lagi`, async ({ context, page }) => {
      await context.route(alamat, (r) =>
        balasan === 'putus' ? r.abort() : r.fulfill({ ...balasan }),
      );
      await page.goto('/');
      expect(await muat(page)).toMatchObject({ galat: GALAT_UNDUH });
      await context.unroute(alamat);
      expect(await muat(page)).toEqual({ ms: expect.any(Number) });
    });
  }
});

test.describe('kontrol: tes ini bisa gagal', () => {
  test("tanpa 'wasm-unsafe-eval' mesin tidak bisa dimuat", async ({ page, browserName }) => {
    await page.goto('/tanpa-wasm/');
    expect(await muat(page)).toMatchObject({ galat: GALAT_UNDUH });
    if (browserName !== 'webkit') {
      expect((await pelanggaran(page)).join('\n')).toContain('script-src');
    }
  });

  test('worker DuckDB tidak ada di server', async ({ page }) => {
    await page.goto('/tanpa-pekerja/');
    expect(await muat(page)).toMatchObject({ galat: GALAT_UNDUH });
  });

  const jalurJson = `/${aset.versiMesin}/wasm_eh/json.duckdb_extension.wasm`;
  const muatDariLuar = (page: Page) =>
    page.evaluate((alamat) => window.uji.muatDariLuar(alamat), ORIGIN_LAIN);

  test('permintaan worker DuckDB ke origin lain ditahan CSP', async ({ page, browserName }) => {
    await page.goto('/');
    await muat(page);
    expect(await muatDariLuar(page)).not.toBe('berhasil');
    if (browserName !== 'webkit') {
      expect((await pelanggaran(page)).join('\n')).toContain(ORIGIN_LAIN);
    }
    expect(lolos).toEqual([]);
  });

  test('tanpa CSP, permintaan yang sama lolos dan terdeteksi', async ({ page }) => {
    await page.goto('/tanpa-csp/');
    await muat(page);
    await muatDariLuar(page);
    expect(lolos).toEqual([jalurJson]);
    expect(keluar).toEqual([`${ORIGIN_LAIN}${jalurJson}`]);
  });
});
