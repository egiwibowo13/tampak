import {
  type DetectionResult,
  type ErrorBody,
  type Filter,
  readAppError,
  type TableRequest,
  type WidgetSpec,
} from '@tampak/core';
import { expose } from 'comlink';
import { createDataEngine, loadEngine } from '../../src';

const violations: string[] = [];
self.addEventListener('securitypolicyviolation', (e) => {
  violations.push(`${e.effectiveDirective} ${e.blockedURI}`);
});

const toRows = (table: { toArray(): { toJSON(): object }[] }) =>
  table.toArray().map((b) => b.toJSON());

const harness = {
  violations: () => violations,

  /** Time to load in ms, or the error the caller received. */
  async load(): Promise<{ ms?: number; error?: ErrorBody | null; cause?: string }> {
    const start = performance.now();
    try {
      await loadEngine();
      return { ms: Math.round(performance.now() - start) };
    } catch (e) {
      return { error: readAppError(e), cause: String((e as Error).cause ?? e) };
    }
  },

  async isSameInstance(): Promise<boolean> {
    const [a, b] = await Promise.all([loadEngine(), loadEngine()]);
    return a === b && a === (await loadEngine());
  },

  async versions() {
    const db = await loadEngine();
    const conn = await db.connect();
    const result = await conn.query(`
      SELECT version() AS engine, extension_version AS parquet, install_mode AS mode
      FROM duckdb_extensions() WHERE extension_name = 'parquet' AND loaded`);
    await conn.close();
    return toRows(result);
  },

  /** The table from `content` is written to Parquet, read back from its bytes, then `sql` runs on it. */
  async roundTrip(content: string, sql: string, parameters: unknown[] = []) {
    const db = await loadEngine();
    const conn = await db.connect();
    try {
      const start = performance.now();
      await conn.query(`COPY (${content}) TO 'write.parquet' (FORMAT parquet, COMPRESSION zstd)`);
      const bytes = await db.copyFileToBuffer('write.parquet');
      await db.dropFile('write.parquet');
      const writeMs = Math.round(performance.now() - start);
      const size = bytes.byteLength;
      const marker = String.fromCharCode(...bytes.slice(0, 4), ...bytes.slice(-4));
      await db.registerFileBuffer('read.parquet', bytes);
      const queryStart = performance.now();
      const ready = await conn.prepare(sql);
      const rows = toRows(await ready.query(...parameters));
      const queryMs = Math.round(performance.now() - queryStart);
      await ready.close();
      return { marker, size, rows, writeMs, queryMs };
    } finally {
      await db.dropFile('read.parquet');
      await conn.close();
    }
  },

  /** `toParquet`, then `loadSheet` and `queryTable` on the bytes it wrote. */
  async sheet(result: DetectionResult, request: TableRequest) {
    const id = '11111111-1111-4111-8111-111111111111';
    let bytes = new Uint8Array();
    const data = createDataEngine(async () => bytes);
    bytes = new Uint8Array(await data.toParquet(result, result.columns));
    const size = bytes.byteLength;
    await data.loadSheet(id, 1);
    return { size, page: await data.queryTable(id, request) };
  },

  /** Loads `result` once, then answers every spec with the same filters. */
  async widgets(result: DetectionResult, specs: WidgetSpec[], filters: Filter[]) {
    const id = '22222222-2222-4222-8222-222222222222';
    let bytes = new Uint8Array();
    const data = createDataEngine(async () => bytes);
    bytes = new Uint8Array(await data.toParquet(result, result.columns));
    await data.loadSheet(id, 1);
    const answers = [];
    for (const spec of specs) {
      try {
        answers.push(await data.queryWidget({ ...spec, sheet_id: id }, filters));
      } catch (e) {
        answers.push(readAppError(e)?.code);
      }
    }
    return answers;
  },

  /** Deliberately makes the DuckDB worker download from another origin. */
  async loadFromOutside(address: string): Promise<string> {
    const conn = await (await loadEngine()).connect();
    try {
      await conn.query(`SET custom_extension_repository = '${address}'`);
      await conn.query('LOAD json');
      return 'success';
    } catch (e) {
      return String(e);
    } finally {
      await conn.close();
    }
  },
};

export type Harness = typeof harness;
expose(harness);
