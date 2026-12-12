/// <reference types="vite/client" />
import { AsyncDuckDB, getPlatformFeatures, VoidLogger } from '@duckdb/duckdb-wasm';
import urlPekerja from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import { GalatTampak } from '@tampak/core';
import aset from '../aset-duckdb.json' with { type: 'json' };

const JALUR_WASM = `/duckdb/${aset.versiPaket}/duckdb-eh.wasm.gz`;
const JALUR_EKSTENSI = '/duckdb-ext';
const JALUR_PARQUET = `${JALUR_EKSTENSI}/${aset.versiMesin}/wasm_eh/parquet.duckdb_extension.wasm`;

/** Dihitung setelah unduhan selesai, jadi internet lambat tidak ikut terhitung. */
const BATAS_MENYALAKAN_MS = 60_000;

const PESAN_GAGAL = 'Penghitung data gagal dimuat. Periksa koneksi internet, lalu coba lagi.';
const PESAN_TIDAK_DIDUKUNG =
  'Browser ini belum bisa menghitung data di Tampak. Perbarui browser ke versi terbaru, lalu coba lagi.';

let mesin: Promise<AsyncDuckDB> | undefined;
let pernahGagal = false;

/**
 * Memuat DuckDB beserta ekstensi parquet, semuanya dari origin sendiri. Mesin hanya dimuat sekali,
 * panggilan berikutnya mendapat mesin yang sama. Setelah gagal, panggilan berikutnya mencoba lagi.
 *
 * @throws {GalatTampak} `mesin_gagal_dimuat`
 */
export function muatMesin(): Promise<AsyncDuckDB> {
  mesin ??= muat().catch((sebab: unknown) => {
    mesin = undefined;
    pernahGagal = true;
    if (sebab instanceof GalatTampak) throw sebab;
    const galat = new GalatTampak('mesin_gagal_dimuat', PESAN_GAGAL);
    galat.cause = sebab;
    throw galat;
  });
  return mesin;
}

async function muat(): Promise<AsyncDuckDB> {
  await pastikanDidukung();
  // Jawaban yang salah (misalnya index.html) bisa tersimpan lama di cache, jadi percobaan ulang
  // harus mengunduh lagi.
  const cache = pernahGagal ? 'reload' : 'default';

  const pekerja = new Worker(urlPekerja);
  // AsyncDuckDB tidak menolak permintaan yang tertunda saat worker mati, jadi dipantau sendiri.
  const pekerjaMati = new Promise<never>((_, tolak) => {
    pekerja.addEventListener('error', (e) => tolak(new Error(e.message || 'Worker gagal dimuat')));
  });
  pekerjaMati.catch(() => {});

  try {
    const db = new AsyncDuckDB(new VoidLogger(), pekerja);
    const wasm = await Promise.race([unduhWasm(cache), pekerjaMati]);
    if (pernahGagal) await fetch(JALUR_PARQUET, { cache }).then((r) => r.arrayBuffer());
    await Promise.race([nyalakan(db, wasm), pekerjaMati]);
    await Promise.race([muatParquet(db), pekerjaMati]);
    return db;
  } catch (e) {
    pekerja.terminate();
    throw e;
  }
}

async function pastikanDidukung(): Promise<void> {
  const { wasmExceptions } = await getPlatformFeatures();
  if (typeof DecompressionStream === 'undefined' || !wasmExceptions) {
    throw new GalatTampak('mesin_gagal_dimuat', PESAN_TIDAK_DIDUKUNG);
  }
  // Modul kosong. Melempar galat jika CSP melarang WASM, karena AsyncDuckDB hanya akan menggantung.
  new WebAssembly.Module(Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0));
}

async function unduhWasm(cache: RequestCache): Promise<Blob> {
  const jawaban = await fetch(JALUR_WASM, { cache });
  if (!jawaban.ok) throw new Error(`${JALUR_WASM}: HTTP ${jawaban.status}`);
  return bukaWasm(await jawaban.blob());
}

/**
 * Sebagian server (termasuk `vite dev` dan `vite preview`) mengirim `.gz` dengan
 * `Content-Encoding: gzip`, sehingga browser sudah membukanya. Karena itu isinya yang diperiksa,
 * bukan nama filenya.
 */
export async function bukaWasm(berkas: Blob): Promise<Blob> {
  const awal = new Uint8Array(await berkas.slice(0, 4).arrayBuffer());
  if (awal[0] === 0x1f && awal[1] === 0x8b) {
    const isi = berkas.stream().pipeThrough(new DecompressionStream('gzip'));
    // DuckDB memakai instantiateStreaming, yang mewajibkan tipe ini.
    return new Response(isi, { headers: { 'Content-Type': 'application/wasm' } }).blob();
  }
  if (String.fromCharCode(...awal) === '\0asm') {
    return new Blob([berkas], { type: 'application/wasm' });
  }
  throw new Error('Isi file mesin bukan WASM');
}

async function nyalakan(db: AsyncDuckDB, wasm: Blob): Promise<void> {
  const url = URL.createObjectURL(wasm);
  let jam: ReturnType<typeof setTimeout> | undefined;
  try {
    // Galat kompilasi di dalam worker DuckDB tidak pernah sampai ke sini, jadi perlu batas waktu.
    const terlaluLama = new Promise<never>((_, tolak) => {
      jam = setTimeout(() => tolak(new Error('DuckDB tidak menyala')), BATAS_MENYALAKAN_MS);
    });
    await Promise.race([db.instantiate(url), terlaluLama]);
  } finally {
    clearTimeout(jam);
    URL.revokeObjectURL(url);
  }
}

async function muatParquet(db: AsyncDuckDB): Promise<void> {
  const koneksi = await db.connect();
  try {
    // Ekstensi lain tidak disediakan. Tanpa dua baris ini DuckDB mencoba mengunduhnya diam diam.
    await koneksi.query('SET autoinstall_known_extensions = false');
    await koneksi.query('SET autoload_known_extensions = false');
    // Cache ini mengenali file dari namanya saja. Versi baru dengan nama yang sama terbaca sebagai
    // campuran isi lama dan baru, sehingga query gagal atau menggantung.
    await koneksi.query('SET enable_external_file_cache = false');
    await koneksi.query(
      `SET custom_extension_repository = '${self.location.origin}${JALUR_EKSTENSI}'`,
    );
    await koneksi.query('LOAD parquet');
  } finally {
    await koneksi.close();
  }
}
