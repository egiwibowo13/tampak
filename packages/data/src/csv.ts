/**
 * Data goes into DuckDB as CSV text, which keeps the load free of `vectorFromArray`. That needs
 * `new Function`, which CSP blocks.
 */
import type { CellValue, ColumnType } from '@tampak/core';

export const DUCK_TYPES: Record<ColumnType, string> = {
  text: 'VARCHAR',
  number: 'DOUBLE',
  rupiah: 'DOUBLE',
  percent: 'DOUBLE',
  date: 'DATE',
};

/** `null` stays unquoted, so it can be told apart from an empty string. */
export const csvField = (value: CellValue) =>
  value === null ? '' : `"${String(value).replaceAll('"', '""')}"`;

/** `schema` holds names and DuckDB types made by our code, never names from a file. */
export function readCsvSql(file: string, schema: [name: string, type: string][]): string {
  const columns = schema.map(([name, type]) => `'${name}': '${type}'`).join(', ');
  return `read_csv('${file}', header = false, auto_detect = false, delim = ',', quote = '"',
    escape = '"', new_line = '\\n', nullstr = '', allow_quoted_nulls = false,
    max_line_size = 16000000, columns = {${columns}})`;
}
