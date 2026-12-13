import { createDashboard, createImport, deleteImport, uploadParquet } from '@tampak/api';
import {
  AppError,
  type DetectionResult,
  detectSheet,
  LIMITS,
  type RawSheet,
  readAppError,
} from '@tampak/core';
import { finalColumns, pagesFor, type SheetState } from './checkModel';
import { requireClient } from './client';
import { readExcel, toParquet } from './workers';

export type ImportStep = 'read' | 'prepare' | 'save';

export type ReadFile = {
  sheets: { raw: RawSheet; table: DetectionResult }[];
  /** Visible sheets without a table, which are not imported. */
  skipped: number;
};

export const titleOf = (fileName: string) =>
  fileName
    .replace(/\.[^.]+$/, '')
    .trim()
    .slice(0, 120) || 'Dashboard';

/** The tables of an Excel file. Nothing is stored. */
export async function readTables(file: File): Promise<ReadFile> {
  const visible = (await readExcel(file)).filter((s) => !s.hidden);
  const sheets = visible.flatMap((raw) => {
    try {
      const table = detectSheet(raw);
      return table.rows.length > 0 ? [{ raw, table }] : [];
    } catch (e) {
      // A sheet without a table (a note, a cover page) is left out, not a failure of the file.
      if (readAppError(e)?.code === 'no_table') return [];
      throw e;
    }
  });
  if (sheets.length === 0)
    throw new AppError(
      'no_table',
      'File ini tidak berisi data. Isi sheetnya di Excel, lalu upload lagi.',
    );
  checkRowLimit(sheets.map((s) => s.table));
  return { sheets, skipped: visible.length - sheets.length };
}

function checkRowLimit(tables: DetectionResult[]) {
  if (tables.some((t) => t.warnings.some((w) => w.code === 'row_limit_exceeded')))
    throw new AppError(
      'too_many_rows',
      'Sheet ini lebih dari 100 ribu baris. Bagi datanya menjadi beberapa file, lalu upload lagi.',
    );
}

/** Confirmed sheets to a saved dashboard. Returns its id. A failure leaves nothing behind. */
export async function saveDashboard(
  file: { name: string; size: number },
  sheets: SheetState[],
  onStep: (step: ImportStep) => void,
): Promise<string> {
  const client = requireClient();
  onStep('prepare');
  checkRowLimit(sheets.map((s) => s.table));
  const prepared = [];
  for (const sheet of sheets) {
    const columns = finalColumns(sheet);
    prepared.push({ sheet, columns, bytes: await toParquet(sheet.table, columns) });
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
    sheets: prepared.map(({ sheet, columns, bytes }) => ({
      name: sheet.table.sheet_name.slice(0, 255),
      table_area: sheet.table.area,
      header_row: sheet.table.header_row,
      row_count: sheet.table.rows.length,
      size_bytes: bytes.byteLength,
      columns,
    })),
  });
  try {
    for (const [i, { bytes }] of prepared.entries()) {
      const sheet = saved.sheets[i] as (typeof saved.sheets)[number];
      await uploadParquet(client, { sheet_id: sheet.id, version: sheet.version, bytes });
    }
    return await createDashboard(client, {
      import_id: saved.import_id,
      title: titleOf(file.name),
      pages: prepared.flatMap(({ sheet }, i) => {
        const sheet_id = saved.sheets[i]?.id as string;
        return pagesFor(sheet, sheet_id).map((page) => ({ ...page, sheet_id }));
      }),
    });
  } catch (e) {
    // What stays behind here is removed later by `cleanupLeftovers`.
    await deleteImport(client, saved.import_id).catch(() => {});
    throw e;
  }
}
