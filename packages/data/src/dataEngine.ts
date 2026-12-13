import type { AsyncDuckDB, AsyncDuckDBConnection } from '@duckdb/duckdb-wasm';
import {
  AppError,
  type CellValue,
  type Column,
  type ColumnType,
  columnIdSchema,
  convertValue,
  type DataEngine,
  type DetectionResult,
  LIMITS,
  type TablePage,
  type TableRequest,
  type TableRow,
} from '@tampak/core';
import { loadEngine } from './engine';

export type DownloadSheet = (sheetId: string, version: number) => Promise<Uint8Array>;

export type TableEngine = Pick<DataEngine, 'toParquet' | 'loadSheet' | 'queryTable'>;

const SHEET_ID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const MAX_PAGE = 1000;

const DUCK_TYPES: Record<ColumnType, string> = {
  text: 'VARCHAR',
  number: 'DOUBLE',
  rupiah: 'DOUBLE',
  percent: 'DOUBLE',
  date: 'DATE',
};

const invalid = () =>
  new AppError('invalid_spec', 'Data ini tidak bisa ditampilkan. Muat ulang halaman.');

/** Column names come from our own ids, and are checked again before they reach the SQL text. */
function quoteColumn(id: string): string {
  if (!columnIdSchema.safeParse(id).success) throw invalid();
  return `"${id}"`;
}

const csvField = (value: CellValue) =>
  value === null ? '' : `"${String(value).replaceAll('"', '""')}"`;

/** CSV keeps the load free of `vectorFromArray`, which needs `new Function` (blocked by CSP). */
function toCsv(result: DetectionResult, columns: Column[]): string {
  const indexes = columns.map((column) => {
    const index = result.columns.findIndex((c) => c.id === column.id);
    if (index < 0) throw invalid();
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
): TableEngine {
  const sheets = new Map<string, { file: string; columns: Map<string, string> }>();
  let writes = 0;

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

  return {
    toParquet(result, columns) {
      if (columns.length === 0) return Promise.reject(invalid());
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
        const schema = [
          ['_row_id', 'VARCHAR'],
          ['_source', 'VARCHAR'],
          ...columns.map((c) => [c.id, DUCK_TYPES[c.type]]),
        ];
        for (const column of columns) quoteColumn(column.id);
        await db.registerFileText(csv, toCsv(result, columns));
        try {
          const spec = schema.map(([name, type]) => `'${name}': '${type}'`).join(', ');
          await connection.query(
            `COPY (SELECT * FROM read_csv('${csv}', header = false, auto_detect = false,
               delim = ',', quote = '"', escape = '"', new_line = '\\n', nullstr = '',
               allow_quoted_nulls = false, max_line_size = 16000000, columns = {${spec}}))
             TO '${parquet}' (FORMAT parquet, COMPRESSION zstd)`,
          );
          return await db.copyFileToBuffer(parquet);
        } finally {
          await db.dropFile(csv);
          await db.dropFile(parquet);
        }
      });
    },

    async loadSheet(sheetId, version) {
      if (!SHEET_ID.test(sheetId) || !Number.isInteger(version) || version < 1) throw invalid();
      const file = `${sheetId}_v${version}.parquet`;
      if (sheets.get(sheetId)?.file === file) return;
      const bytes = await download(sheetId, version);
      await withConnection(async (db, connection) => {
        await db.registerFileBuffer(file, bytes);
        const described = await rowsOf(
          connection,
          `DESCRIBE SELECT * FROM read_parquet('${file}')`,
        );
        const old = sheets.get(sheetId);
        sheets.set(sheetId, {
          file,
          columns: new Map(described.map((r) => [String(r.column_name), String(r.column_type)])),
        });
        if (old) await db.dropFile(old.file);
      });
    },

    queryTable(sheetId: string, request: TableRequest): Promise<TablePage> {
      const sheet = sheets.get(sheetId);
      const { offset, limit, sort } = request;
      // Filters arrive with the query builder. Ignoring them silently would show wrong numbers.
      if (
        !sheet ||
        (request.filters?.length ?? 0) > 0 ||
        !Number.isInteger(offset) ||
        offset < 0 ||
        !Number.isInteger(limit) ||
        limit < 1 ||
        limit > MAX_PAGE
      )
        return Promise.reject(invalid());

      const ids = [...sheet.columns.keys()].filter((name) => !name.startsWith('_'));
      if (sort && !ids.includes(sort.column)) return Promise.reject(invalid());
      const select = ids.map((id) =>
        sheet.columns.get(id) === 'DATE'
          ? `CAST(${quoteColumn(id)} AS VARCHAR) AS ${quoteColumn(id)}`
          : quoteColumn(id),
      );
      const order = sort
        ? `${quoteColumn(sort.column)} ${sort.direction === 'desc' ? 'DESC' : 'ASC'} NULLS LAST, `
        : '';

      return withConnection(async (_, connection) => {
        const source = `read_parquet('${sheet.file}', file_row_number = true)`;
        const count = await rowsOf(connection, `SELECT count(*)::INTEGER AS n FROM ${source}`);
        const found = await rowsOf(
          connection,
          `SELECT ${['_row_id', '_source', ...select].join(', ')} FROM ${source}
           ORDER BY ${order}file_row_number LIMIT ${limit} OFFSET ${offset}`,
        );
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
