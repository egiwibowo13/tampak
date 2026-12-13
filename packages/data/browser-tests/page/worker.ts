import {
  type DetectionResult,
  type ErrorBody,
  type Filter,
  type RowEdit,
  readAppError,
  type TablePage,
  type TableRequest,
  type WidgetSpec,
} from '@tampak/core';
import { expose } from 'comlink';
import { createDataEngine, loadEngine, type Replacement } from '../../src';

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

  /**
   * Loads version 1 with `stored` pending edits, then saves `later` ones. Then compacts, and loads
   * the compacted file as version 2.
   */
  async edits(result: DetectionResult, stored: RowEdit[], later: RowEdit[], specs: WidgetSpec[]) {
    const id = '33333333-3333-4333-8333-333333333333';
    const files: Uint8Array[] = [];
    const data = createDataEngine(
      async (_, version) => new Uint8Array(files[version - 1] as Uint8Array),
      loadEngine,
      async (_, version) => (version === 1 ? stored : []),
    );
    files[0] = await data.toParquet(result, result.columns);
    const read = async () => {
      const widgets = [];
      for (const spec of specs) widgets.push(await data.queryWidget({ ...spec, sheet_id: id }, []));
      return { table: await data.queryTable(id, { offset: 0, limit: 100 }), widgets };
    };
    await data.loadSheet(id, 1);
    const loaded = await read();
    await data.applyEdits(id, later);
    const saved = await read();
    await data.applyEdits(id, later);
    const again = await read();
    const merged = await data.mergeEdits(new Uint8Array(files[0]), [...later, ...stored]);
    files[1] = merged.bytes;
    await data.loadSheet(id, 2);
    return { loaded, saved, again, merged: merged.row_count, compacted: await read() };
  },

  /** `edits` compacted into `old`, then `pending` ones and a new upload of `next`. */
  async replace(
    old: DetectionResult,
    edits: RowEdit[],
    pending: RowEdit[],
    next: DetectionResult,
  ): Promise<{
    summary?: Omit<Replacement, 'bytes'>;
    table?: TablePage;
    error?: ErrorBody | null;
  }> {
    const id = '44444444-4444-4444-8444-444444444444';
    let bytes = new Uint8Array();
    const data = createDataEngine(async () => new Uint8Array(bytes));
    const base = await data.toParquet(old, old.columns);
    const compacted = await data.mergeEdits(base, edits);
    try {
      const { bytes: replaced, ...summary } = await data.replaceRows(
        compacted.bytes,
        pending,
        old.columns,
        next,
      );
      bytes = new Uint8Array(replaced);
      await data.loadSheet(id, 1);
      return { summary, table: await data.queryTable(id, { offset: 0, limit: 100 }) };
    } catch (e) {
      return { error: readAppError(e) };
    }
  },

  async editTiming(result: DetectionResult, edits: RowEdit[], one: RowEdit) {
    const id = '55555555-5555-4555-8555-555555555555';
    let bytes = new Uint8Array();
    const data = createDataEngine(async () => new Uint8Array(bytes));
    bytes = new Uint8Array(await data.toParquet(result, result.columns));
    const time = async (run: () => Promise<unknown>) => {
      const start = performance.now();
      await run();
      return Math.round(performance.now() - start);
    };
    await data.loadSheet(id, 1);
    return {
      apply: await time(() => data.applyEdits(id, edits)),
      one: await time(() => data.applyEdits(id, [one])),
      table: await time(() => data.queryTable(id, { offset: 50_000, limit: 50 })),
      merge: await time(() => data.mergeEdits(new Uint8Array(bytes), edits)),
    };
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
