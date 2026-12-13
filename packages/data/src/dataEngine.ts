import type { AsyncDuckDB, AsyncDuckDBConnection } from '@duckdb/duckdb-wasm';
import {
  AppError,
  type CellValue,
  type Column,
  convertValue,
  type DataEngine,
  type DetectionResult,
  LIMITS,
  type RowEdit,
  type TablePage,
  type TableRequest,
  type TableRow,
  type WidgetResult,
  widgetSpecSchema,
} from '@tampak/core';
import { csvField, DUCK_TYPES, readCsvSql } from './csv';
import { loadEngine } from './engine';
import { whereSql } from './query';
import { type Replacement, replaceExcelRows } from './replace';
import {
  applyRowEdits,
  createRowTable,
  dataColumns,
  type Session,
  storedColumns,
  writeParquet,
} from './rows';
import { column, invalidSpec, raw, type Sql } from './sql';
import { type Run, runWidget } from './widget';

export type DownloadSheet = (sheetId: string, version: number) => Promise<Uint8Array>;

/** Edits not yet compacted into the Parquet file of `version`. */
export type ListEdits = (sheetId: string, version: number) => Promise<RowEdit[]>;

export type TableEngine = DataEngine & {
  /** Shows edits just saved on a loaded sheet. Does nothing if the sheet is not loaded. */
  applyEdits(sheetId: string, edits: RowEdit[]): Promise<void>;
  /** A Parquet file with the edits merged in, for compaction. Loaded sheets are not touched. */
  mergeEdits(base: Uint8Array, edits: RowEdit[]): Promise<{ bytes: Uint8Array; row_count: number }>;
  /** A new upload over stored data. `columns` are those of the dashboard. */
  replaceRows(
    base: Uint8Array,
    edits: RowEdit[],
    columns: Column[],
    table: DetectionResult,
  ): Promise<Replacement>;
};

const SHEET_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MAX_PAGE = 1000;

function toCsv(result: DetectionResult, columns: Column[]): string {
  const indexes = columns.map((column) => {
    const index = result.columns.findIndex((c) => c.id === column.id);
    if (index < 0) throw invalidSpec();
    return index;
  });
  return result.rows
    .map((row, i) => {
      const values = columns.map((column, c) =>
        csvField(convertValue(row[indexes[c] as number] ?? null, column.type, column.text_format)),
      );
      return [csvField(`r${result.row_numbers[i]}`), '"excel"', ...values].join(',');
    })
    .join('\n');
}

export function createDataEngine(
  download: DownloadSheet,
  engine: () => Promise<AsyncDuckDB> = loadEngine,
  listEdits?: ListEdits,
): TableEngine {
  type Loaded = {
    file: string;
    columns: Map<string, string>;
    /** Set once the sheet has edits. Until then queries read the Parquet file directly. */
    table?: string;
    revision: number;
  };
  const sheets = new Map<string, Loaded>();
  let writes = 0;
  const nextName = () => `t${++writes}`;
  /** Loads and edits of one sheet run one after another. */
  const queues = new Map<string, Promise<unknown>>();
  function inOrder<T>(sheetId: string, run: () => Promise<T>): Promise<T> {
    const result = (queues.get(sheetId) ?? Promise.resolve()).catch(() => {}).then(run);
    queues.set(sheetId, result);
    return result;
  }

  async function withConnection<T>(
    run: (db: AsyncDuckDB, connection: AsyncDuckDBConnection) => Promise<T>,
  ): Promise<T> {
    const db = await engine();
    const connection = await db.connect();
    try {
      return await run(db, connection);
    } finally {
      await connection.close();
    }
  }

  const rowsOf = async (connection: AsyncDuckDBConnection, sql: string) =>
    (await connection.query(sql)).toArray().map((r) => r.toJSON() as Record<string, unknown>);

  const runner =
    (connection: AsyncDuckDBConnection): Run =>
    async ({ text, params }: Sql) => {
      if (params.length === 0) return rowsOf(connection, text);
      const statement = await connection.prepare(text);
      try {
        return (await statement.query(...params))
          .toArray()
          .map((r) => r.toJSON() as Record<string, unknown>);
      } finally {
        await statement.close();
      }
    };

  const loading = new Map<string, Promise<void>>();

  async function describe(connection: AsyncDuckDBConnection, file: string) {
    const rows = await rowsOf(connection, `DESCRIBE SELECT * FROM read_parquet('${file}')`);
    return new Map(rows.map((r) => [String(r.column_name), String(r.column_type)]));
  }

  async function addEdits(session: Session, sheet: Loaded, edits: RowEdit[]) {
    let table = sheet.table;
    if (!table) {
      table = nextName();
      await createRowTable(session, table, sheet.file, sheet.columns);
    }
    try {
      await applyRowEdits(session, table, sheet.columns, edits);
    } catch (e) {
      if (!sheet.table) await session.connection.query(`DROP TABLE IF EXISTS ${table}`);
      throw e;
    }
    sheet.table = table;
  }

  async function load(sheetId: string, version: number, file: string) {
    // Edits first: if the sheet is compacted in between, the download fails instead of showing old
    // data without its edits.
    const edits = (await listEdits?.(sheetId, version)) ?? [];
    const bytes = await download(sheetId, version);
    await withConnection(async (db, connection) => {
      await db.registerFileBuffer(file, bytes);
      const sheet: Loaded = { file, columns: await describe(connection, file), revision: 0 };
      if (edits.length > 0) await addEdits({ db, connection, nextName }, sheet, edits);
      const old = sheets.get(sheetId);
      sheets.set(sheetId, sheet);
      if (old) {
        answers.clear();
        if (old.table) await connection.query(`DROP TABLE IF EXISTS ${old.table}`);
        await db.dropFile(old.file);
      }
    });
  }

  /** Works on a file that is only needed for this one call. */
  async function withFile<T>(
    bytes: Uint8Array,
    run: (session: Session, file: string, types: Map<string, string>) => Promise<T>,
  ): Promise<T> {
    return withConnection(async (db, connection) => {
      const file = `${nextName()}.parquet`;
      await db.registerFileBuffer(file, bytes);
      try {
        return await run({ db, connection, nextName }, file, await describe(connection, file));
      } finally {
        await db.dropFile(file);
      }
    });
  }

  /** Answers per sheet file, revision, spec, and filters. A new data version is a new file. */
  const answers = new Map<string, WidgetResult>();

  return {
    toParquet(result, columns) {
      if (columns.length === 0) return Promise.reject(invalidSpec());
      if (result.rows.length > LIMITS.rowCount)
        return Promise.reject(
          new AppError(
            'too_many_rows',
            'Sheet ini lebih dari 100 ribu baris. Bagi datanya menjadi beberapa file, lalu upload lagi.',
          ),
        );
      return withConnection(async (db, connection) => {
        const csv = `write${++writes}.csv`;
        const parquet = `write${writes}.parquet`;
        const schema: [string, string][] = [
          ['_row_id', 'VARCHAR'],
          ['_source', 'VARCHAR'],
          ...columns.map((c): [string, string] => [c.id, DUCK_TYPES[c.type]]),
        ];
        for (const c of columns) column(c.id);
        await db.registerFileText(csv, toCsv(result, columns));
        try {
          await connection.query(
            `COPY (SELECT * FROM ${readCsvSql(csv, schema)})
             TO '${parquet}' (FORMAT parquet, COMPRESSION zstd)`,
          );
          return await db.copyFileToBuffer(parquet);
        } finally {
          await db.dropFile(csv);
          await db.dropFile(parquet);
        }
      });
    },

    loadSheet(sheetId, version) {
      if (!SHEET_ID.test(sheetId) || !Number.isInteger(version) || version < 1)
        return Promise.reject(invalidSpec());
      const file = `${sheetId}_v${version}.parquet`;
      if (sheets.get(sheetId)?.file === file) return Promise.resolve();
      let pending = loading.get(file);
      if (!pending) {
        pending = inOrder(sheetId, () => load(sheetId, version, file)).finally(() =>
          loading.delete(file),
        );
        loading.set(file, pending);
      }
      return pending;
    },

    applyEdits(sheetId, edits) {
      return inOrder(sheetId, async () => {
        const sheet = sheets.get(sheetId);
        if (!sheet || edits.length === 0) return;
        await withConnection(async (db, connection) => {
          await addEdits({ db, connection, nextName }, sheet, edits);
        });
        sheet.revision++;
        answers.clear();
      });
    },

    mergeEdits(base, edits) {
      return withFile(base, async (session, file, types) => {
        const table = nextName();
        try {
          await createRowTable(session, table, file, types);
          await applyRowEdits(session, table, types, edits);
          const [count] = await rowsOf(
            session.connection,
            `SELECT CAST(count(*) AS INTEGER) AS n FROM ${table}`,
          );
          const bytes = await writeParquet(
            session,
            `SELECT ${storedColumns(types)} FROM ${table} ORDER BY _ord`,
          );
          return { bytes, row_count: Number(count?.n ?? 0) };
        } finally {
          await session.connection.query(`DROP TABLE IF EXISTS ${table}`);
        }
      });
    },

    replaceRows(base, edits, columns, table) {
      return withFile(base, (session, file, types) =>
        replaceExcelRows(session, file, types, edits, columns, table),
      );
    },

    queryWidget(spec, globalFilters) {
      const parsed = widgetSpecSchema.safeParse(spec);
      const sheet = parsed.success ? sheets.get(parsed.data.sheet_id) : undefined;
      if (!parsed.success || !sheet) return Promise.reject(invalidSpec());
      const key = JSON.stringify([sheet.file, sheet.revision, parsed.data, globalFilters]);
      const known = answers.get(key);
      if (known) return Promise.resolve(known);
      return withConnection(async (_, connection) => {
        const result = await runWidget(
          runner(connection),
          raw(sheet.table ?? `read_parquet('${sheet.file}')`),
          sheet.columns,
          parsed.data,
          globalFilters,
        );
        answers.set(key, result);
        return result;
      });
    },

    queryTable(sheetId: string, request: TableRequest): Promise<TablePage> {
      const sheet = sheets.get(sheetId);
      const { offset, limit, sort, filters = [] } = request;
      if (
        !sheet ||
        !Number.isInteger(offset) ||
        offset < 0 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > MAX_PAGE
      )
        return Promise.reject(invalidSpec());

      const ids = dataColumns(sheet.columns);
      if (sort && !ids.includes(sort.column)) return Promise.reject(invalidSpec());
      let where: Sql;
      try {
        where = whereSql(filters, sheet.columns);
      } catch (e) {
        return Promise.reject(e);
      }
      const select = ids.map((id) =>
        sheet.columns.get(id) === 'DATE'
          ? `CAST(${column(id).text} AS VARCHAR) AS ${column(id).text}`
          : column(id).text,
      );
      const order = sort
        ? `${column(sort.column).text} ${sort.direction === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, `
        : '';

      return withConnection(async (_, connection) => {
        const run = runner(connection);
        const source = sheet.table ?? `read_parquet('${sheet.file}', file_row_number = true)`;
        const position = sheet.table ? '_ord' : 'file_row_number';
        const count = await run({
          text: `SELECT count(*)::INTEGER AS n FROM ${source} ${where.text}`,
          params: where.params,
        });
        const found = await run({
          text: `SELECT ${['_row_id', '_source', ...select].join(', ')} FROM ${source} ${where.text}
                 ORDER BY ${order}${position} LIMIT ${limit} OFFSET ${offset}`,
          params: where.params,
        });
        return {
          total_rows: Number(count[0]?.n ?? 0),
          rows: found.map((r) => ({
            row_id: String(r._row_id),
            source: r._source as TableRow['source'],
            values: Object.fromEntries(ids.map((id) => [id, (r[id] ?? null) as CellValue])),
          })),
        };
      });
    },
  };
}
