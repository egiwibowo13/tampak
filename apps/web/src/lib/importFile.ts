import { createDashboard, createImport, deleteImport, uploadParquet } from '@tampak/api';
import { AppError, detectSheet, LIMITS, readAppError } from '@tampak/core';
import { requireClient } from './client';
import { readExcel, toParquet } from './workers';

export type ImportStep = 'read' | 'prepare' | 'save';

/** Excel file to a saved dashboard. Returns its id. A failure leaves nothing behind. */
export async function importFile(file: File, onStep: (step: ImportStep) => void): Promise<string> {
  const client = requireClient();
  onStep('read');
  const tables = (await readExcel(file))
    .filter((s) => !s.hidden)
    .flatMap((s) => {
      try {
        const table = detectSheet(s);
        return table.rows.length > 0 ? [table] : [];
      } catch (e) {
        // A sheet without a table (a note, a cover page) is left out, not a failure of the file.
        if (readAppError(e)?.code === 'no_table') return [];
        throw e;
      }
    });
  if (tables.length === 0)
    throw new AppError(
      'no_table',
      'File ini tidak berisi data. Isi sheetnya di Excel, lalu upload lagi.',
    );

  onStep('prepare');
  if (tables.some((t) => t.warnings.some((w) => w.code === 'row_limit_exceeded')))
    throw new AppError(
      'too_many_rows',
      'Sheet ini lebih dari 100 ribu baris. Bagi datanya menjadi beberapa file, lalu upload lagi.',
    );
  const prepared = [];
  for (const table of tables) {
    prepared.push({ table, bytes: await toParquet(table, table.columns) });
  }
  if (prepared.reduce((sum, p) => sum + p.bytes.byteLength, 0) > LIMITS.fileSize)
    throw new AppError(
      'file_too_large',
      'Data dari file ini lebih dari 10 MB. Hapus sheet atau kolom yang tidak dipakai, lalu upload lagi.',
    );

  onStep('save');
  const saved = await createImport(client, {
    file_name: file.name.slice(0, 255),
    size_bytes: file.size,
    sheets: prepared.map(({ table, bytes }) => ({
      name: table.sheet_name.slice(0, 255),
      table_area: table.area,
      header_row: table.header_row,
      row_count: table.rows.length,
      size_bytes: bytes.byteLength,
      columns: table.columns,
    })),
  });
  try {
    for (const [i, { bytes }] of prepared.entries()) {
      const sheet = saved.sheets[i] as (typeof saved.sheets)[number];
      await uploadParquet(client, { sheet_id: sheet.id, version: sheet.version, bytes });
    }
    return await createDashboard(client, {
      import_id: saved.import_id,
      title:
        file.name
          .replace(/\.[^.]+$/, '')
          .trim()
          .slice(0, 120) || 'Dashboard',
      pages: prepared.map(({ table }, i) => {
        const sheet_id = saved.sheets[i]?.id as string;
        const title = table.sheet_name.trim().slice(0, 120) || 'Sheet';
        return {
          title,
          sheet_id,
          widgets: [{ version: 1, kind: 'table', title, sheet_id, measures: [] }],
        };
      }),
    });
  } catch (e) {
    // What stays behind here is removed later by `cleanupLeftovers`.
    await deleteImport(client, saved.import_id).catch(() => {});
    throw e;
  }
}
