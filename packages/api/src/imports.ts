import { type Column, columnSchema } from '@tampak/core';
import type { TampakClient } from './client.ts';
import { appError, ensureOk, unwrap } from './errors.ts';
import { deleteSheetFiles, listSheetFolders, ROWS_PER_REQUEST } from './parquet.ts';

const LEFTOVER_AGE_MS = 24 * 60 * 60 * 1000;
/** Ids travel in the URL, so they are split to keep the URL short enough. */
const IDS_PER_REQUEST = 100;
const ORIGINAL_NAME_LENGTH = 500;
const DISPLAY_NAME_LENGTH = 200;

export type NewSheet = {
  name: string;
  /** Such as `A4:G316`. */
  table_area: string;
  header_row: number;
  row_count: number;
  /** Size of Parquet version 1. */
  size_bytes: number;
  columns: Column[];
};

export type NewImport = {
  file_name: string;
  size_bytes: number;
  sheets: NewSheet[];
};

export type SavedImport = {
  import_id: string;
  /** Same order as the `sheets` sent. Their first Parquet is uploaded as version 1. */
  sheets: { id: string; version: 1 }[];
};

/**
 * Step 1 of 3 when saving an upload. Continue with `uploadParquet` for every sheet, then
 * `createDashboard`. Until step 3 is done, nothing shows in the dashboard list. If a later step
 * fails, call `deleteImport`.
 */
export async function createImport(client: TampakClient, input: NewImport): Promise<SavedImport> {
  const import_id = crypto.randomUUID();
  const sheets = input.sheets.map((s) => ({
    ...s,
    id: crypto.randomUUID(),
    columns: checkColumns(s),
  }));
  if (sheets.length === 0)
    throw appError('invalid_request', 'Belum ada sheet yang dipilih. Pilih minimal satu sheet.');

  ensureOk(
    await client
      .from('imports')
      .insert({ id: import_id, file_name: input.file_name, size_bytes: input.size_bytes }),
  );
  try {
    ensureOk(
      await client.from('sheets').insert(
        sheets.map((s, position) => ({
          id: s.id,
          import_id,
          position,
          name: s.name,
          table_area: s.table_area,
          header_row: s.header_row,
          row_count: s.row_count,
          size_bytes: s.size_bytes,
        })),
      ),
    );
    ensureOk(
      await client.from('columns').insert(
        sheets.flatMap((s) =>
          s.columns.map(({ text_format, aggregation, original_name, ...c }) => ({
            ...c,
            sheet_id: s.id,
            aggregation: aggregation ?? null,
            decimal_separator: text_format.decimal,
            date_order: text_format.date_order,
            original_name: [...original_name].slice(0, ORIGINAL_NAME_LENGTH).join(''),
          })),
        ),
      ),
    );
  } catch (e) {
    // No file yet, so removing the rows is enough. If this fails too, `cleanupLeftovers` handles it.
    await client.from('imports').delete().eq('id', import_id);
    throw e;
  }
  return { import_id, sheets: sheets.map((s) => ({ id: s.id, version: 1 })) };
}

function checkColumns(s: NewSheet): Column[] {
  if (s.columns.length === 0)
    throw appError(
      'invalid_request',
      `Sheet ${s.name} tidak punya kolom. Atur ulang area tabelnya, lalu coba lagi.`,
    );
  // Reading back, PostgREST cuts off columns above this limit without saying so.
  if (s.columns.length > ROWS_PER_REQUEST)
    throw appError(
      'invalid_request',
      `Sheet ${s.name} punya lebih dari 1.000 kolom. Hapus kolom yang tidak dipakai, lalu upload lagi.`,
    );
  const tooLong = s.columns.find((c) => c.display_name.length > DISPLAY_NAME_LENGTH);
  if (tooLong)
    throw appError(
      'invalid_request',
      `Nama kolom ${tooLong.source_column} di sheet ${s.name} terlalu panjang. Pendekkan menjadi paling banyak ${DISPLAY_NAME_LENGTH} huruf.`,
    );
  const parsed = columnSchema.array().safeParse(s.columns);
  if (!parsed.success) throw appError('invalid_request');
  return parsed.data;
}

/**
 * Deletes one upload with its dashboard, edits, and files. Files go first, because once the rows are
 * gone nothing points at them. Safe to repeat after an interruption.
 */
export async function deleteImport(client: TampakClient, importId: string): Promise<void> {
  const sheets = unwrap(await client.from('sheets').select('id').eq('import_id', importId));
  for (const s of sheets) await deleteSheetFiles(client, s.id);
  ensureOk(await client.from('imports').delete().eq('id', importId));
}

/**
 * Removes what an interrupted save left behind: imports older than a day that never became a
 * dashboard, and files without a sheet. Call once when the app opens.
 */
export async function cleanupLeftovers(client: TampakClient, now = new Date()): Promise<void> {
  const cutoff = new Date(now.getTime() - LEFTOVER_AGE_MS).toISOString();
  const leftovers = unwrap(
    await client
      .from('imports')
      .select('id, dashboards(id)')
      .is('dashboards', null)
      .lt('created_at', cutoff),
  );
  for (const i of leftovers) await deleteImport(client, i.id);

  // A sheet row is always created before its file. Listing folders first means an upload running in
  // another tab is not taken for a leftover.
  const folders = await listSheetFolders(client);
  for (let i = 0; i < folders.length; i += IDS_PER_REQUEST) {
    const chunk = folders.slice(i, i + IDS_PER_REQUEST);
    const found = unwrap(await client.from('sheets').select('id').in('id', chunk));
    const known = new Set(found.map((s) => s.id));
    for (const id of chunk) if (!known.has(id)) await deleteSheetFiles(client, id);
  }
}
