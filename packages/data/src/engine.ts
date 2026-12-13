/// <reference types="vite/client" />
import { AsyncDuckDB, getPlatformFeatures, VoidLogger } from '@duckdb/duckdb-wasm';
import workerUrl from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';
import { AppError } from '@tampak/core';
import assets from '../duckdb-assets.json' with { type: 'json' };

const WASM_PATH = `/duckdb/${assets.packageVersion}/duckdb-eh.wasm.gz`;
const EXTENSION_DIR = '/duckdb-ext';
const PARQUET_PATH = `${EXTENSION_DIR}/${assets.engineVersion}/wasm_eh/parquet.duckdb_extension.wasm`;

/** Counted after the download finishes, so a slow connection is not included. */
const START_TIMEOUT_MS = 60_000;

const MSG_LOAD_FAILED = 'Penghitung data gagal dimuat. Periksa koneksi internet, lalu coba lagi.';
const MSG_UNSUPPORTED =
  'Browser ini belum bisa menghitung data di Tampak. Perbarui browser ke versi terbaru, lalu coba lagi.';

let engine: Promise<AsyncDuckDB> | undefined;
let hasFailed = false;

/**
 * Loads DuckDB together with the parquet extension, all from our own origin. The engine is loaded
 * only once, later calls get the same engine. After a failure, the next call tries again.
 *
 * @throws {AppError} `engine_load_failed`
 */
export function loadEngine(): Promise<AsyncDuckDB> {
  engine ??= load().catch((cause: unknown) => {
    engine = undefined;
    hasFailed = true;
    if (cause instanceof AppError) throw cause;
    const error = new AppError('engine_load_failed', MSG_LOAD_FAILED);
    error.cause = cause;
    throw error;
  });
  return engine;
}

async function load(): Promise<AsyncDuckDB> {
  await assertSupported();
  // A wrong answer (for example index.html) can stay in the cache for a long time, so a retry
  // must download again.
  const cache = hasFailed ? 'reload' : 'default';

  const worker = new Worker(workerUrl);
  // AsyncDuckDB does not reject pending requests when the worker dies, so it is watched here.
  const workerDied = new Promise<never>((_, reject) => {
    worker.addEventListener('error', (e) =>
      reject(new Error(e.message || 'Worker failed to load')),
    );
  });
  workerDied.catch(() => {});

  try {
    const db = new AsyncDuckDB(new VoidLogger(), worker);
    const wasm = await Promise.race([fetchWasm(cache), workerDied]);
    if (hasFailed) await fetch(PARQUET_PATH, { cache }).then((r) => r.arrayBuffer());
    await Promise.race([startDuckDb(db, wasm), workerDied]);
    await Promise.race([loadParquet(db), workerDied]);
    return db;
  } catch (e) {
    worker.terminate();
    throw e;
  }
}

async function assertSupported(): Promise<void> {
  const { wasmExceptions } = await getPlatformFeatures();
  if (typeof DecompressionStream === 'undefined' || !wasmExceptions) {
    throw new AppError('engine_load_failed', MSG_UNSUPPORTED);
  }
  // Empty module. Throws if CSP forbids WASM, because AsyncDuckDB would otherwise hang.
  new WebAssembly.Module(Uint8Array.of(0, 0x61, 0x73, 0x6d, 1, 0, 0, 0));
}

async function fetchWasm(cache: RequestCache): Promise<Blob> {
  const response = await fetch(WASM_PATH, { cache });
  if (!response.ok) throw new Error(`${WASM_PATH}: HTTP ${response.status}`);
  return decodeWasm(await response.blob());
}

/**
 * Some servers (including `vite dev` and `vite preview`) send `.gz` with
 * `Content-Encoding: gzip`, so the browser has already decompressed it. That is why the content
 * is checked, not the file name.
 */
export async function decodeWasm(file: Blob): Promise<Blob> {
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (head[0] === 0x1f && head[1] === 0x8b) {
    const stream = file.stream().pipeThrough(new DecompressionStream('gzip'));
    // DuckDB uses instantiateStreaming, which requires this type.
    return new Response(stream, { headers: { 'Content-Type': 'application/wasm' } }).blob();
  }
  if (String.fromCharCode(...head) === '\0asm') {
    return new Blob([file], { type: 'application/wasm' });
  }
  throw new Error('Engine file is not WASM');
}

async function startDuckDb(db: AsyncDuckDB, wasm: Blob): Promise<void> {
  const url = URL.createObjectURL(wasm);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    // Compile errors inside the DuckDB worker never reach this point, so a timeout is needed.
    const tooSlow = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('DuckDB did not start')), START_TIMEOUT_MS);
    });
    await Promise.race([db.instantiate(url), tooSlow]);
  } finally {
    clearTimeout(timer);
    URL.revokeObjectURL(url);
  }
}

async function loadParquet(db: AsyncDuckDB): Promise<void> {
  const connection = await db.connect();
  try {
    // Other extensions are not provided. Without these two lines DuckDB tries to download them
    // silently.
    await connection.query('SET autoinstall_known_extensions = false');
    await connection.query('SET autoload_known_extensions = false');
    // This cache identifies files by name only. A new version with the same name is read as a mix
    // of old and new content, so queries fail or hang.
    await connection.query('SET enable_external_file_cache = false');
    await connection.query(
      `SET custom_extension_repository = '${self.location.origin}${EXTENSION_DIR}'`,
    );
    await connection.query('LOAD parquet');
  } finally {
    await connection.close();
  }
}
