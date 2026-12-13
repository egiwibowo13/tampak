/** A new upload of the same data: rows from Excel are replaced, rows added on the web stay. */
import {
  AppError,
  type Column,
  convertValue,
  type DetectionResult,
  LIMITS,
  type RowEdit,
} from '@tampak/core';
import { csvField, DUCK_TYPES, readCsvSql } from './csv';
import { applyRowEdits, createRowTable, type Session, storedColumns, writeParquet } from './rows';
import { invalidSpec } from './sql';

export type Replacement = {
  bytes: Uint8Array;
  row_count: number;
  /** Rows added on the web, kept. */
  kept_web_rows: number;
  /** Excel rows that were changed on the web. Their changes are gone with the old rows. */
  lost_edited_rows: number;
  /** Columns of the new file that the dashboard does not have. Their values are not stored. */
  ignored_columns: string[];
  /** Filled cells that do not fit the column type, stored as empty. */
  unreadable_cells: number;
};

const clean = (name: string) => name.trim().replace(/\s+/g, ' ').toLowerCase();

/** A name, plus how many times it came before, so that repeated headers still pair up. */
function nameKeys(columns: Column[]): string[] {
  const seen = new Map<string, number>();
  return columns.map((c) => {
    const name = clean(c.original_name) || `column ${c.source_column}`;
    const times = seen.get(name) ?? 0;
    seen.set(name, times + 1);
    return JSON.stringify([name, times]);
  });
}

/** For every stored column, the index of the column with the same header in the new file. */
function pairColumns(columns: Column[], table: DetectionResult) {
  const found = nameKeys(table.columns);
  const wanted = nameKeys(columns);
  const indexes = wanted.map((key) => found.indexOf(key));
  const missing = columns.filter((_, i) => indexes[i] === -1).map((c) => c.original_name);
  if (missing.length > 0)
    throw new AppError(
      'invalid_request',
      `File baru tidak punya kolom ${missing.join(', ')}. Samakan nama kolomnya dengan file lama, lalu upload lagi.`,
    );
  return {
    indexes,
    ignored: table.columns.filter((_, i) => !indexes.includes(i)).map((c) => c.display_name),
  };
}

export async function replaceExcelRows(
  session: Session,
  oldFile: string,
  types: ReadonlyMap<string, string>,
  edits: RowEdit[],
  columns: Column[],
  table: DetectionResult,
): Promise<Replacement> {
  for (const c of columns) if (types.get(c.id) !== DUCK_TYPES[c.type]) throw invalidSpec();
  const { indexes, ignored } = pairColumns(columns, table);
  const { db, connection, nextName } = session;

  // Row ids differ from every earlier upload, so an edit saved for an old row never lands on a
  // new one.
  const upload = crypto.randomUUID().slice(0, 8);
  let unreadable = 0;
  const lines = table.rows.map((row, r) => {
    const values = columns.map((c, i) => {
      const index = indexes[i] as number;
      const raw = row[index] ?? null;
      const format = table.columns[index]?.text_format ?? c.text_format;
      const value = convertValue(raw, c.type, format);
      if (value === null && raw !== null && String(raw).trim() !== '') unreadable++;
      return csvField(value);
    });
    return [csvField(`r${table.row_numbers[r]}_${upload}`), '"excel"', '"false"', ...values].join(
      ',',
    );
  });
  const schema: [string, string][] = [
    ['_row_id', 'VARCHAR'],
    ['_source', 'VARCHAR'],
    ['_edited', 'BOOLEAN'],
    ...columns.map((c): [string, string] => [c.id, DUCK_TYPES[c.type]]),
  ];

  const old = nextName();
  const csv = `${nextName()}.csv`;
  const next = nextName();
  try {
    await createRowTable(session, old, oldFile, types);
    await applyRowEdits(session, old, types, edits);
    const [counts] = (
      await connection.query(
        `SELECT CAST(count(*) FILTER (WHERE _source = 'web') AS INTEGER) AS web,
                CAST(count(*) FILTER (WHERE _source = 'excel' AND _edited) AS INTEGER) AS lost
         FROM ${old}`,
      )
    )
      .toArray()
      .map((r) => r.toJSON() as { web: number; lost: number });
    const kept = Number(counts?.web ?? 0);
    const total = table.rows.length + kept;
    if (total > LIMITS.rowCount)
      throw new AppError(
        'too_many_rows',
        'Sheet ini lebih dari 100 ribu baris. Bagi datanya menjadi beberapa file, lalu upload lagi.',
      );

    await db.registerFileText(csv, lines.join('\n'));
    // `_ord` puts the web rows, in their old order, after the rows from Excel.
    await connection.query(
      `CREATE TABLE ${next} AS
       SELECT ${storedColumns(types)}, row_number() OVER () AS _ord
       FROM ${readCsvSql(csv, schema)}`,
    );
    await connection.query(
      `INSERT INTO ${next} BY NAME
       SELECT ${storedColumns(types)}, ${table.rows.length} + row_number() OVER (ORDER BY _ord) AS _ord
       FROM ${old} WHERE _source = 'web'`,
    );
    return {
      bytes: await writeParquet(
        session,
        `SELECT ${storedColumns(types)} FROM ${next} ORDER BY _ord`,
      ),
      row_count: total,
      kept_web_rows: kept,
      lost_edited_rows: Number(counts?.lost ?? 0),
      ignored_columns: ignored,
      unreadable_cells: unreadable,
    };
  } finally {
    await connection.query(`DROP TABLE IF EXISTS ${old}`);
    await connection.query(`DROP TABLE IF EXISTS ${next}`);
    await db.dropFile(csv);
  }
}
