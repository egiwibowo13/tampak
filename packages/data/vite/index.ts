import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import type { Plugin } from 'vite';
import assets from '../duckdb-assets.json' with { type: 'json' };

/** Size limit for one file on Cloudflare Pages. */
export const MAX_FILE_SIZE = 25 * 1024 * 1024;
const SUPABASE_PLACEHOLDER = '__SUPABASE_URL__';

/**
 * Vite plugin for apps that use `@tampak/data`:
 * - puts the DuckDB engine and the parquet extension in `public/`, with pinned checksums
 * - fills the Supabase address in `dist/_headers` from `VITE_SUPABASE_URL`
 * - fails the build if any file is larger than 25 MiB
 */
export function tampakDataPlugin(): Plugin[] {
  return [duckdbAssets(), checkDist()];
}

function duckdbAssets(): Plugin {
  return {
    name: 'tampak:duckdb-assets',
    // Must finish before Vite lists the contents of public/, so it is not in buildStart.
    async configResolved(config) {
      await prepareAssets(config.publicDir, config.cacheDir);
    },
  };
}

type Options = { assets?: typeof assets; download?: (url: string) => Promise<Uint8Array> };

/** `tempDir` must be on the same file system as `publicDir`, so the file move stays intact. */
export async function prepareAssets(
  publicDir: string,
  tempDir: string,
  { assets: keys = assets, download = downloadFile }: Options = {},
): Promise<void> {
  const wasmTarget = join(publicDir, 'duckdb', keys.packageVersion, 'duckdb-eh.wasm.gz');
  const extensionPath = `${keys.engineVersion}/wasm_eh/parquet.duckdb_extension.wasm`;
  const extensionTarget = join(publicDir, 'duckdb-ext', extensionPath);

  await Promise.all([
    (async () => {
      if (await matches(wasmTarget, keys.sha256Wasm, promisify(gunzip))) return;
      const source = createRequire(import.meta.url).resolve(
        '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm',
      );
      const content = await readFile(source);
      assertChecksum(content, keys.sha256Wasm, source);
      await writeAtomic(wasmTarget, await promisify(gzip)(content, { level: 9 }), tempDir);
    })(),
    (async () => {
      if (await matches(extensionTarget, keys.sha256Parquet)) return;
      const url = `https://extensions.duckdb.org/${extensionPath}`;
      const content = await download(url);
      assertChecksum(content, keys.sha256Parquet, url);
      await writeAtomic(extensionTarget, content, tempDir);
    })(),
  ]);
}

async function downloadFile(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to download ${url}: HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

const sha256 = (content: Uint8Array) => createHash('sha256').update(content).digest('hex');

function assertChecksum(content: Uint8Array, expected: string, origin: string): void {
  const actual = sha256(content);
  if (actual !== expected) {
    throw new Error(
      `Checksum mismatch for ${origin}.\n  expected ${expected}\n  actual   ${actual}\n` +
        'If the DuckDB version was changed on purpose, update packages/data/duckdb-assets.json.',
    );
  }
}

async function matches(
  file: string,
  expected: string,
  decode: (content: Uint8Array) => Promise<Uint8Array> = async (content) => content,
): Promise<boolean> {
  if (!existsSync(file)) return false;
  try {
    return sha256(await decode(await readFile(file))) === expected;
  } catch {
    return false; // Broken archive, it will be rebuilt.
  }
}

/** Build and dev server can run at the same time, so a half-written file must never be visible. */
async function writeAtomic(target: string, content: Uint8Array, tempDir: string): Promise<void> {
  await mkdir(tempDir, { recursive: true });
  await mkdir(dirname(target), { recursive: true });
  const file = join(tempDir, `tampak-${randomUUID()}`);
  await writeFile(file, content);
  await rename(file, target);
}

export function checkDist(): Plugin {
  let distDir = '';
  let supabaseUrl: string | undefined;
  let written = false;
  return {
    name: 'tampak:check-dist',
    apply: 'build',
    configResolved(config) {
      distDir = resolve(config.root, config.build.outDir);
      supabaseUrl = config.env.VITE_SUPABASE_URL;
    },
    writeBundle() {
      written = true;
    },
    // Last, so files from other plugins (for example the service worker) are checked too.
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        if (!written) return; // The build already failed earlier.
        if (!supabaseUrl) {
          this.warn(
            'VITE_SUPABASE_URL is empty. The CSP in _headers will block connections to Supabase.',
          );
        }
        const file = join(distDir, '_headers');
        await writeFile(file, fillHeaders(await readFile(file, 'utf8'), supabaseUrl));
        await assertSizes(distDir);
      },
    },
  };
}

export function fillHeaders(template: string, supabaseUrl: string | undefined): string {
  if (!template.includes(SUPABASE_PLACEHOLDER)) {
    throw new Error(`${SUPABASE_PLACEHOLDER} not found in _headers`);
  }
  // Only the origin is used, so the variable's content cannot add other CSP rules.
  const origin = supabaseUrl ? new URL(supabaseUrl).origin : '';
  if (origin === 'null') throw new Error('VITE_SUPABASE_URL must start with http:// or https://');
  return template.replaceAll(` ${SUPABASE_PLACEHOLDER}`, origin && ` ${origin}`);
}

async function assertSizes(dir: string): Promise<void> {
  const tooLarge: string[] = [];
  for (const entry of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    const { size } = await stat(file);
    if (size > MAX_FILE_SIZE) {
      tooLarge.push(`${relative(dir, file)} (${(size / 1024 / 1024).toFixed(1)} MiB)`);
    }
  }
  if (tooLarge.length > 0) {
    throw new Error(`File exceeds the 25 MiB Cloudflare Pages limit: ${tooLarge.join(', ')}`);
  }
}
