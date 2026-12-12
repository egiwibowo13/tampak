import { createHash } from 'node:crypto';

import { access, mkdir, mkdtemp, readFile, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { build } from 'vite';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import aset from '../aset-duckdb.json' with { type: 'json' };
import { BATAS_FILE, isiHeader, periksaDist, siapkanAset } from '../vite/index';

const sha256 = (isi: Uint8Array) => createHash('sha256').update(isi).digest('hex');

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'tampak-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('siapkanAset', () => {
  const ekstensi = new TextEncoder().encode('ekstensi tiruan');
  const kunci = { ...aset, sha256Parquet: sha256(ekstensi) };
  const jalurEkstensi = 'duckdb-ext/v1.5.4/wasm_eh/parquet.duckdb_extension.wasm';
  const jalurWasm = 'duckdb/1.33.1-dev57.0/duckdb-eh.wasm.gz';
  const siapkan = (pilihan: Parameters<typeof siapkanAset>[2]) =>
    siapkanAset(join(dir, 'public'), join(dir, 'sementara'), pilihan);

  test('menaruh kedua file, dan tidak mengunduh lagi jika sudah cocok', async () => {
    const unduh = vi.fn(async () => ekstensi);
    await siapkan({ aset: kunci, unduh });
    await siapkan({ aset: kunci, unduh });

    expect(unduh.mock.calls).toEqual([
      ['https://extensions.duckdb.org/v1.5.4/wasm_eh/parquet.duckdb_extension.wasm'],
    ]);
    const gz = await readFile(join(dir, 'public', jalurWasm));
    expect(gz.byteLength).toBeLessThan(BATAS_FILE);
    expect(sha256(gunzipSync(gz))).toBe(aset.sha256Wasm);
  }, 30_000);

  test('file yang rusak di public/ diganti', async () => {
    const unduh = vi.fn(async () => ekstensi);
    await mkdir(join(dir, 'public/duckdb-ext/v1.5.4/wasm_eh'), { recursive: true });
    await writeFile(join(dir, 'public', jalurEkstensi), 'rusak');
    await siapkan({ aset: kunci, unduh });
    expect(sha256(await readFile(join(dir, 'public', jalurEkstensi)))).toBe(kunci.sha256Parquet);
  }, 30_000);

  test('ekstensi yang checksumnya berbeda ditolak dan tidak ditulis', async () => {
    const unduh = async () => new TextEncoder().encode('diubah orang');
    await expect(siapkan({ aset: kunci, unduh })).rejects.toThrow(/Checksum .* tidak cocok/);
    await expect(access(join(dir, 'public', jalurEkstensi))).rejects.toThrow();
  }, 30_000);

  test('wasm yang checksumnya berbeda ditolak dan tidak ditulis', async () => {
    const salah = { ...kunci, sha256Wasm: '0'.repeat(64) };
    await expect(siapkan({ aset: salah, unduh: async () => ekstensi })).rejects.toThrow(
      /Checksum .*duckdb-eh\.wasm tidak cocok/,
    );
    await expect(access(join(dir, 'public', jalurWasm))).rejects.toThrow();
  }, 30_000);
});

describe('isiHeader', () => {
  const templat = "  Content-Security-Policy: connect-src 'self' blob: __SUPABASE_URL__; x";

  test('hanya memakai origin, jadi aturan CSP lain tidak bisa disisipkan', () => {
    expect(isiHeader(templat, 'https://abc.supabase.co/rest/v1; script-src *')).toBe(
      "  Content-Security-Policy: connect-src 'self' blob: https://abc.supabase.co; x",
    );
  });

  test('tanpa alamat, koneksi keluar tetap tertutup', () => {
    expect(isiHeader(templat, undefined)).toBe(
      "  Content-Security-Policy: connect-src 'self' blob:; x",
    );
  });

  test('menolak alamat dan templat yang salah', () => {
    expect(() => isiHeader(templat, 'abc.supabase.co')).toThrow();
    expect(() => isiHeader(templat, 'localhost:54321')).toThrow(/http/);
    expect(() => isiHeader('tanpa penanda', 'https://abc.supabase.co')).toThrow(/penanda|__SUPA/);
  });
});

describe('build', () => {
  const jalankan = () =>
    build({
      root: dir,
      configFile: false,
      logLevel: 'silent',
      plugins: [periksaDist()],
    });
  beforeEach(async () => {
    await mkdir(join(dir, 'public'));
    await writeFile(join(dir, 'index.html'), '<!doctype html><title>x</title>');
    await writeFile(join(dir, '.env'), 'VITE_SUPABASE_URL=https://abc.supabase.co');
    await writeFile(join(dir, 'public/_headers'), "/*\n  C: connect-src 'self' __SUPABASE_URL__;");
    await writeFile(join(dir, 'public/besar.bin'), '');
  });

  test('lulus jika tepat 25 MiB, dan _headers terisi', async () => {
    await truncate(join(dir, 'public/besar.bin'), BATAS_FILE);
    await jalankan();
    expect(await readFile(join(dir, 'dist/_headers'), 'utf8')).toBe(
      "/*\n  C: connect-src 'self' https://abc.supabase.co;",
    );
  });

  test('gagal jika ada file di atas 25 MiB', async () => {
    await truncate(join(dir, 'public/besar.bin'), BATAS_FILE + 1);
    await expect(jalankan()).rejects.toThrow(/melebihi batas 25 MiB.*besar\.bin/);
  });

  test('gagal jika _headers tidak ada', async () => {
    await rm(join(dir, 'public/_headers'));
    await expect(jalankan()).rejects.toThrow(/_headers/);
  });
});
