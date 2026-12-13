/**
 * Rows of one sheet as a DuckDB table, so that edits from the web can be applied to them. Besides
 * the data columns the table has `_row_id`, `_source`, `_edited` (changed on the web, kept through
 * compaction so a new upload can say how many edits are lost), and `_ord` (row order).
 */
import type { AsyncDuckDB, AsyncDuckDBConnection } from '@duckdb/duckdb-wasm';
import type { CellValue, RowEdit } from '@tampak/core';
import { csvField, readCsvSql } from './csv';
import type { ColumnTypes } from './query';
import { column, invalidSpec } from './sql';

export type Session = {
  db: AsyncDuckDB;
  connection: AsyncDuckDBConnection;
  nextName: () => string;
};

/** Ids of the data columns, in file order. */
export const dataColumns = (types: ColumnTypes) =>
  [...types.keys()].filter((name) => !name.startsWith('_'));

export async function createRowTable(
  { connection }: Session,
  table: string,
  file: string,
  types: ColumnTypes,
): Promise<void> {
  const edited = types.has('_edited') ? '' : 'false AS _edited, ';
  await connection.query(
    `CREATE TABLE ${table} AS
     SELECT * EXCLUDE (file_row_number), ${edited}file_row_number AS _ord
     FROM read_parquet('${file}', file_row_number = true)`,
  );
}

type Change = { insert: boolean; values: Map<string, CellValue> };

/** The stored value must fit the column, otherwise a chart would silently show a wrong number. */
function checkValue(value: CellValue, type: string): CellValue {
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  if (type === 'DOUBLE') {
    if (typeof value !== 'number' || !Number.isFinite(value)) throw invalidSpec();
  } else if (type === 'DATE') {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw invalidSpec();
  } else if (typeof value !== 'string') throw invalidSpec();
  return value;
}

/** One change per row. Later edits win, column by column. Columns the sheet lacks are left out. */
function mergeByRow(edits: RowEdit[], types: ColumnTypes): Map<string, Change> {
  const ordered = [...edits].sort(
    (a, b) => compare(a.created_at, b.created_at) || compare(a.id, b.id),
  );
  const rows = new Map<string, Change>();
  for (const edit of ordered) {
    const change = rows.get(edit.row_key) ?? { insert: false, values: new Map() };
    change.insert ||= edit.action === 'insert';
    for (const [id, value] of Object.entries(edit.data)) {
      const type = types.get(id);
      if (type && !id.startsWith('_')) change.values.set(id, checkValue(value, type));
    }
    rows.set(edit.row_key, change);
  }
  return rows;
}

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Applying the same edit again changes nothing: an update sets values, and an insert of a row that
 * is already there works as an update. An update of a row that no longer exists is ignored.
 */
export async function applyRowEdits(
  { db, connection, nextName }: Session,
  table: string,
  types: ColumnTypes,
  edits: RowEdit[],
): Promise<void> {
  const rows = mergeByRow(edits, types);
  if (rows.size === 0) return;
  const ids = dataColumns(types);
  const name = nextName();
  const csv = `${name}.csv`;
  const lines = [...rows].map(([key, change], i) =>
    [
      csvField(key),
      csvField(change.insert),
      csvField(i),
      ...ids.flatMap((id) => [
        csvField(change.values.has(id)),
        csvField(change.values.get(id) ?? null),
      ]),
    ].join(','),
  );
  const schema: [string, string][] = [
    ['k', 'VARCHAR'],
    ['ins', 'BOOLEAN'],
    ['seq', 'INTEGER'],
    ...ids.flatMap((id, i): [string, string][] => [
      [`h${i}`, 'BOOLEAN'],
      [`v${i}`, types.get(id) as string],
    ]),
  ];
  await db.registerFileText(csv, lines.join('\n'));
  try {
    await connection.query(`CREATE TEMP TABLE ${name} AS SELECT * FROM ${readCsvSql(csv, schema)}`);
    const set = ids.map((id, i) => {
      const target = column(id).text;
      return `${target} = CASE WHEN e.h${i} THEN e.v${i} ELSE t.${target} END`;
    });
    await connection.query('BEGIN TRANSACTION');
    try {
      await connection.query(
        `UPDATE ${table} AS t SET ${[...set, '_edited = true'].join(', ')}
         FROM ${name} AS e WHERE t._row_id = e.k`,
      );
      const targets = ids.map((id) => column(id).text);
      await connection.query(
        `INSERT INTO ${table} (${['_row_id', '_source', '_edited', '_ord', ...targets].join(', ')})
         SELECT e.k, 'web', false,
           (SELECT coalesce(max(_ord), -1) FROM ${table}) + row_number() OVER (ORDER BY e.seq),
           ${ids.map((_, i) => `e.v${i}`).join(', ')}
         FROM ${name} AS e
         WHERE e.ins AND NOT EXISTS (SELECT 1 FROM ${table} AS t WHERE t._row_id = e.k)`,
      );
      await connection.query('COMMIT');
    } catch (e) {
      await connection.query('ROLLBACK');
      throw e;
    }
  } finally {
    await connection.query(`DROP TABLE IF EXISTS ${name}`);
    await db.dropFile(csv);
  }
}

export async function writeParquet(
  { db, connection, nextName }: Session,
  select: string,
): Promise<Uint8Array> {
  const file = `${nextName()}.parquet`;
  try {
    await connection.query(`COPY (${select}) TO '${file}' (FORMAT parquet, COMPRESSION zstd)`);
    return await db.copyFileToBuffer(file);
  } finally {
    await db.dropFile(file);
  }
}

export const storedColumns = (types: ColumnTypes) =>
  ['_row_id', '_source', '_edited', ...dataColumns(types).map((id) => column(id).text)].join(', ');
