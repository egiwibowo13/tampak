import { createHash } from 'node:crypto';

import { access, mkdir, mkdtemp, readFile, rm, truncate, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { build } from 'vite';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import assets from '../duckdb-assets.json' with { type: 'json' };
import { checkDist, fillHeaders, MAX_FILE_SIZE, prepareAssets } from '../vite/index';

const sha256 = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'tampak-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('prepareAssets', () => {
  const extension = new TextEncoder().encode('fake extension');
  const keys = { ...assets, sha256Parquet: sha256(extension) };
  const extensionPath = 'duckdb-ext/v1.5.4/wasm_eh/parquet.duckdb_extension.wasm';
  const wasmPath = 'duckdb/1.33.1-dev57.0/duckdb-eh.wasm.gz';
  const prepare = (options: Parameters<typeof prepareAssets>[2]) =>
    prepareAssets(join(dir, 'public'), join(dir, 'tmp'), options);

  test('puts both files, and does not download again if they already match', async () => {
    const download = vi.fn(async () => extension);
    await prepare({ assets: keys, download });
    await prepare({ assets: keys, download });

    expect(download.mock.calls).toEqual([
      ['https://extensions.duckdb.org/v1.5.4/wasm_eh/parquet.duckdb_extension.wasm'],
    ]);
    const gz = await readFile(join(dir, 'public', wasmPath));
    expect(gz.byteLength).toBeLessThan(MAX_FILE_SIZE);
    expect(sha256(gunzipSync(gz))).toBe(assets.sha256Wasm);
  }, 30_000);

  test('a broken file in public/ is replaced', async () => {
    const download = vi.fn(async () => extension);
    await mkdir(join(dir, 'public/duckdb-ext/v1.5.4/wasm_eh'), { recursive: true });
    await writeFile(join(dir, 'public', extensionPath), 'broken');
    await prepare({ assets: keys, download });
    expect(sha256(await readFile(join(dir, 'public', extensionPath)))).toBe(keys.sha256Parquet);
  }, 30_000);

  test('an extension with the wrong checksum is rejected and not written', async () => {
    const download = async () => new TextEncoder().encode('tampered');
    await expect(prepare({ assets: keys, download })).rejects.toThrow(/Checksum mismatch for .*/);
    await expect(access(join(dir, 'public', extensionPath))).rejects.toThrow();
  }, 30_000);

  test('a wasm file with the wrong checksum is rejected and not written', async () => {
    const wrong = { ...keys, sha256Wasm: '0'.repeat(64) };
    await expect(prepare({ assets: wrong, download: async () => extension })).rejects.toThrow(
      /Checksum mismatch for .*duckdb-eh\.wasm/,
    );
    await expect(access(join(dir, 'public', wasmPath))).rejects.toThrow();
  }, 30_000);
});

describe('fillHeaders', () => {
  const template = "  Content-Security-Policy: connect-src 'self' blob: __SUPABASE_URL__; x";

  test('uses only the origin, so other CSP rules cannot be injected', () => {
    expect(fillHeaders(template, 'https://abc.supabase.co/rest/v1; script-src *')).toBe(
      "  Content-Security-Policy: connect-src 'self' blob: https://abc.supabase.co; x",
    );
  });

  test('without an address, outgoing connections stay closed', () => {
    expect(fillHeaders(template, undefined)).toBe(
      "  Content-Security-Policy: connect-src 'self' blob:; x",
    );
  });

  test('rejects a wrong address and a wrong template', () => {
    expect(() => fillHeaders(template, 'abc.supabase.co')).toThrow();
    expect(() => fillHeaders(template, 'localhost:54321')).toThrow(/http/);
    expect(() => fillHeaders('without placeholder', 'https://abc.supabase.co')).toThrow(
      /placeholder|__SUPA/,
    );
  });
});

describe('build', () => {
  const run = () =>
    build({
      root: dir,
      configFile: false,
      logLevel: 'silent',
      plugins: [checkDist()],
    });
  beforeEach(async () => {
    await mkdir(join(dir, 'public'));
    await writeFile(join(dir, 'index.html'), '<!doctype html><title>x</title>');
    await writeFile(join(dir, '.env'), 'VITE_SUPABASE_URL=https://abc.supabase.co');
    await writeFile(join(dir, 'public/_headers'), "/*\n  C: connect-src 'self' __SUPABASE_URL__;");
    await writeFile(join(dir, 'public/large.bin'), '');
  });

  test('passes at exactly 25 MiB, and _headers is filled in', async () => {
    await truncate(join(dir, 'public/large.bin'), MAX_FILE_SIZE);
    await run();
    expect(await readFile(join(dir, 'dist/_headers'), 'utf8')).toBe(
      "/*\n  C: connect-src 'self' https://abc.supabase.co;",
    );
  });

  test('fails if any file is over 25 MiB', async () => {
    await truncate(join(dir, 'public/large.bin'), MAX_FILE_SIZE + 1);
    await expect(run()).rejects.toThrow(/exceeds the 25 MiB.*large\.bin/);
  });

  test('fails if _headers is missing', async () => {
    await rm(join(dir, 'public/_headers'));
    await expect(run()).rejects.toThrow(/_headers/);
  });
});
