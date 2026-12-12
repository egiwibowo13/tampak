import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { gunzip, gzip } from 'node:zlib';
import type { Plugin } from 'vite';
import aset from '../aset-duckdb.json' with { type: 'json' };

/** Batas ukuran satu file di Cloudflare Pages. */
export const BATAS_FILE = 25 * 1024 * 1024;
const PENANDA_SUPABASE = '__SUPABASE_URL__';

/**
 * Plugin Vite untuk aplikasi yang memakai `@tampak/data`:
 * - menaruh mesin DuckDB dan ekstensi parquet di `public/`, dengan checksum yang dikunci
 * - mengisi alamat Supabase di `dist/_headers` dari `VITE_SUPABASE_URL`
 * - menggagalkan build jika ada file di atas 25 MiB
 */
export function tampakData(): Plugin[] {
  return [asetDuckdb(), periksaDist()];
}

function asetDuckdb(): Plugin {
  return {
    name: 'tampak:aset-duckdb',
    // Harus selesai sebelum Vite mendata isi public/, jadi bukan di buildStart.
    async configResolved(config) {
      await siapkanAset(config.publicDir, config.cacheDir);
    },
  };
}

type Pilihan = { aset?: typeof aset; unduh?: (url: string) => Promise<Uint8Array> };

/** `sementara` harus satu sistem file dengan `publicDir`, supaya pemindahan filenya utuh. */
export async function siapkanAset(
  publicDir: string,
  sementara: string,
  { aset: kunci = aset, unduh = unduhFile }: Pilihan = {},
): Promise<void> {
  const tujuanWasm = join(publicDir, 'duckdb', kunci.versiPaket, 'duckdb-eh.wasm.gz');
  const jalurEkstensi = `${kunci.versiMesin}/wasm_eh/parquet.duckdb_extension.wasm`;
  const tujuanEkstensi = join(publicDir, 'duckdb-ext', jalurEkstensi);

  await Promise.all([
    (async () => {
      if (await cocok(tujuanWasm, kunci.sha256Wasm, promisify(gunzip))) return;
      const sumber = createRequire(import.meta.url).resolve(
        '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm',
      );
      const isi = await readFile(sumber);
      pastikanCocok(isi, kunci.sha256Wasm, sumber);
      await tulisUtuh(tujuanWasm, await promisify(gzip)(isi, { level: 9 }), sementara);
    })(),
    (async () => {
      if (await cocok(tujuanEkstensi, kunci.sha256Parquet)) return;
      const url = `https://extensions.duckdb.org/${jalurEkstensi}`;
      const isi = await unduh(url);
      pastikanCocok(isi, kunci.sha256Parquet, url);
      await tulisUtuh(tujuanEkstensi, isi, sementara);
    })(),
  ]);
}

async function unduhFile(url: string): Promise<Uint8Array> {
  const jawaban = await fetch(url);
  if (!jawaban.ok) throw new Error(`Gagal mengunduh ${url}: HTTP ${jawaban.status}`);
  return new Uint8Array(await jawaban.arrayBuffer());
}

const sha256 = (isi: Uint8Array) => createHash('sha256').update(isi).digest('hex');

function pastikanCocok(isi: Uint8Array, harapan: string, asal: string): void {
  const nyata = sha256(isi);
  if (nyata !== harapan) {
    throw new Error(
      `Checksum ${asal} tidak cocok.\n  diharapkan ${harapan}\n  didapat    ${nyata}\n` +
        'Jika versi DuckDB memang diganti, perbarui packages/data/aset-duckdb.json.',
    );
  }
}

async function cocok(
  file: string,
  harapan: string,
  buka: (isi: Uint8Array) => Promise<Uint8Array> = async (isi) => isi,
): Promise<boolean> {
  if (!existsSync(file)) return false;
  try {
    return sha256(await buka(await readFile(file))) === harapan;
  } catch {
    return false; // Arsip rusak, dibuat ulang.
  }
}

/** Build dan dev server bisa berjalan bersamaan, jadi file setengah jadi tidak boleh terlihat. */
async function tulisUtuh(tujuan: string, isi: Uint8Array, sementara: string): Promise<void> {
  await mkdir(sementara, { recursive: true });
  await mkdir(dirname(tujuan), { recursive: true });
  const file = join(sementara, `tampak-${randomUUID()}`);
  await writeFile(file, isi);
  await rename(file, tujuan);
}

export function periksaDist(): Plugin {
  let dist = '';
  let supabase: string | undefined;
  let sudahDitulis = false;
  return {
    name: 'tampak:periksa-dist',
    apply: 'build',
    configResolved(config) {
      dist = resolve(config.root, config.build.outDir);
      supabase = config.env.VITE_SUPABASE_URL;
    },
    writeBundle() {
      sudahDitulis = true;
    },
    // Paling akhir, supaya file dari plugin lain (misalnya service worker) ikut diperiksa.
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        if (!sudahDitulis) return; // Build sudah gagal lebih dulu.
        if (!supabase) {
          this.warn(
            'VITE_SUPABASE_URL kosong. CSP di _headers akan memblokir koneksi ke Supabase.',
          );
        }
        const berkas = join(dist, '_headers');
        await writeFile(berkas, isiHeader(await readFile(berkas, 'utf8'), supabase));
        await pastikanUkuran(dist);
      },
    },
  };
}

export function isiHeader(templat: string, supabaseUrl: string | undefined): string {
  if (!templat.includes(PENANDA_SUPABASE)) {
    throw new Error(`${PENANDA_SUPABASE} tidak ditemukan di _headers`);
  }
  // Hanya origin yang dipakai, jadi isi variabel tidak bisa menambah aturan CSP lain.
  const asal = supabaseUrl ? new URL(supabaseUrl).origin : '';
  if (asal === 'null') throw new Error('VITE_SUPABASE_URL harus diawali http:// atau https://');
  return templat.replaceAll(` ${PENANDA_SUPABASE}`, asal && ` ${asal}`);
}

async function pastikanUkuran(dir: string): Promise<void> {
  const terlaluBesar: string[] = [];
  for (const isi of await readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!isi.isFile()) continue;
    const file = join(isi.parentPath, isi.name);
    const { size } = await stat(file);
    if (size > BATAS_FILE) {
      terlaluBesar.push(`${relative(dir, file)} (${(size / 1024 / 1024).toFixed(1)} MiB)`);
    }
  }
  if (terlaluBesar.length > 0) {
    throw new Error(`File melebihi batas 25 MiB Cloudflare Pages: ${terlaluBesar.join(', ')}`);
  }
}
