import { AppError, detectSheet, type RawSheet, readAppError } from '@tampak/core';

export type FileSummary = {
  sheets: { name: string; rows: number; columns: number }[];
  /** Visible sheets without a table, such as a note or a cover page. */
  skipped: string[];
};

/** What the upload screen shows about a file. Throws when the file cannot go to the next step. */
export function summarizeSheets(raw: RawSheet[]): FileSummary {
  const summary: FileSummary = { sheets: [], skipped: [] };
  for (const sheet of raw.filter((s) => !s.hidden)) {
    try {
      const table = detectSheet(sheet);
      if (table.warnings.some((w) => w.code === 'row_limit_exceeded'))
        throw new AppError(
          'too_many_rows',
          `Sheet ${sheet.name} lebih dari 100 ribu baris. Bagi datanya menjadi beberapa file, lalu upload lagi.`,
        );
      if (table.rows.length === 0) summary.skipped.push(sheet.name);
      else
        summary.sheets.push({
          name: table.sheet_name,
          rows: table.rows.length,
          columns: table.columns.length,
        });
    } catch (e) {
      if (readAppError(e)?.code !== 'no_table') throw e;
      summary.skipped.push(sheet.name);
    }
  }
  if (summary.sheets.length === 0)
    throw new AppError(
      'no_table',
      'File ini tidak berisi data. Isi sheetnya di Excel, lalu upload lagi.',
    );
  return summary;
}
