/** Saving edits from the web, merging them into the stored file, and the Excel download. */
import {
  COMPACT_AFTER_EDITS,
  compactRowEdits,
  type Dashboard,
  readDashboard,
  type SavedSheet,
  saveRowEdit,
} from '@tampak/api';
import { AppError, LIMITS, readAppError } from '@tampak/core';
import { toEditData } from '@tampak/data/input';
import { requireClient } from './client';
import { sheetEdits } from './offline';
import {
  applyEdits,
  dataApi,
  readAllRows,
  readTable,
  resetDataWorker,
  writeExcel,
} from './workers';

/** Edits saved per sheet since the last merge in this tab. */
const pending = new Map<string, number>();

/**
 * Merges stored edits into a new file. Returns true when the dashboard has to be read again. A
 * failure is not shown: the edits stay stored and are still applied when the sheet is loaded.
 */
export async function compactSheets(sheets: Pick<SavedSheet, 'id'>[]): Promise<boolean> {
  let changed = false;
  for (const { id } of sheets) {
    pending.delete(id);
    try {
      if (await compactRowEdits(requireClient(), await dataApi(), id)) changed = true;
    } catch (e) {
      // Another tab merged first.
      if (readAppError(e)?.code === 'version_conflict') changed = true;
    }
  }
  return changed;
}

export async function openDashboard(id: string): Promise<Dashboard> {
  const dashboard = await readDashboard(requireClient(), id);
  if (!(await compactSheets(dashboard.sheets))) return dashboard;
  return readDashboard(requireClient(), id);
}

type Typed = Record<string, string>;

/**
 * Stores one changed or new row and shows it on the loaded sheet. `full` means there are enough
 * stored edits to merge them now.
 */
async function save(
  sheet: SavedSheet,
  row: { key: string; action: 'update' | 'insert' },
  input: Typed,
): Promise<{ full: boolean }> {
  const edit = await saveRowEdit(requireClient(), {
    sheet_id: sheet.id,
    row_key: row.key,
    action: row.action,
    data: toEditData(sheet.columns, input),
  });
  try {
    await applyEdits(sheet.id, [edit]);
  } catch {
    // The edit is stored. Loading the sheet again picks it up.
    resetDataWorker();
  }
  // Keeps the offline copy up to date. The edit is saved, so a failure here does not matter.
  void sheetEdits(sheet.id, sheet.data_version).catch(() => {});
  const count = (pending.get(sheet.id) ?? 0) + 1;
  pending.set(sheet.id, count);
  return { full: count >= COMPACT_AFTER_EDITS };
}

export const saveCell = (sheet: SavedSheet, rowKey: string, columnId: string, typed: string) =>
  save(sheet, { key: rowKey, action: 'update' }, { [columnId]: typed });

export async function addRow(sheet: SavedSheet, rowKey: string, input: Typed) {
  if (Object.values(input).every((v) => v.trim() === ''))
    throw new AppError('invalid_request', 'Semua isian masih kosong. Isi minimal satu kolom.');
  const { total_rows } = await readTable(sheet.id, sheet.data_version, { offset: 0, limit: 1 });
  if (total_rows >= LIMITS.rowCount)
    throw new AppError(
      'too_many_rows',
      'Sheet ini sudah 100 ribu baris. Simpan data baru di file terpisah.',
    );
  return save(sheet, { key: rowKey, action: 'insert' }, input);
}

/** Every row of every sheet, without the columns the user chose to ignore. */
export async function exportExcel(title: string, sheets: SavedSheet[]): Promise<void> {
  const tables = [];
  for (const sheet of sheets)
    tables.push({
      name: sheet.name,
      columns: sheet.columns.filter((c) => c.role !== 'ignore'),
      rows: await readAllRows(sheet.id, sheet.data_version),
    });
  const bytes = await writeExcel(tables);
  const url = URL.createObjectURL(
    new Blob([bytes], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = `${title.replace(/[\\/:*?"<>|]/g, ' ').trim() || 'Dashboard'}.xlsx`;
  link.click();
  // Some browsers read the address after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
