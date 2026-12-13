/**
 * Edits from the web (`row_edits`), compaction, and a new upload over stored data. The merging runs
 * in the data engine of the browser, which is passed in.
 */
import {
  type CellValue,
  type Column,
  type DetectionResult,
  type RowEdit,
  rowEditSchema,
} from '@tampak/core';
import type { TampakClient } from './client.ts';
import { appError, currentUserId, storageError, unwrap } from './errors.ts';
import { compactSheet, downloadParquet, ROWS_PER_REQUEST, uploadParquet } from './parquet.ts';

/** RI 10.5: compact after this many edits, and whenever a dashboard is opened again. */
export const COMPACT_AFTER_EDITS = 500;

/** A file for the next version that is older than this was left by an interrupted compaction. */
const LEFTOVER_FILE_AGE_MS = 10 * 60 * 1000;

export type NewRowEdit = {
  sheet_id: string;
  /** `row_id` from the table. For a new row, `newRowKey()`. */
  row_key: string;
  action: 'update' | 'insert';
  /** Changed columns only, already converted to the column type. */
  data: Record<string, CellValue>;
};

export const newRowKey = (): string => `w_${crypto.randomUUID()}`;

const FIELDS = 'id, sheet_id, row_key, action, data, created_at';

function readEdit(row: unknown): RowEdit {
  const parsed = rowEditSchema.safeParse(row);
  if (!parsed.success) throw appError('unknown');
  return parsed.data;
}

/** Returns the stored edit, to hand to `applyEdits` of the data engine. */
export async function saveRowEdit(client: TampakClient, edit: NewRowEdit): Promise<RowEdit> {
  const checked = rowEditSchema
    .pick({ sheet_id: true, row_key: true, action: true, data: true })
    .safeParse(edit);
  if (!checked.success) throw appError('invalid_request');
  return readEdit(
    unwrap(await client.from('row_edits').insert(checked.data).select(FIELDS).single()),
  );
}

async function sheetVersion(client: TampakClient, sheetId: string): Promise<number> {
  const found = unwrap(await client.from('sheets').select('data_version').eq('id', sheetId));
  if (!found[0]) throw appError('not_found');
  return found[0].data_version;
}

/**
 * Edits not yet merged into the file of `version`, oldest first. If the sheet has moved on, the
 * list would be incomplete for that file, so the error is `version_conflict`.
 */
export async function listRowEdits(
  client: TampakClient,
  sheetId: string,
  version: number,
): Promise<RowEdit[]> {
  const edits: RowEdit[] = [];
  for (let from = 0; ; from += ROWS_PER_REQUEST) {
    const page = unwrap(
      await client
        .from('row_edits')
        .select(FIELDS)
        .eq('sheet_id', sheetId)
        .order('created_at')
        .order('id')
        .range(from, from + ROWS_PER_REQUEST - 1),
    );
    edits.push(...page.map(readEdit));
    if (page.length < ROWS_PER_REQUEST) break;
  }
  // Checked after reading: a compaction removes edits and raises the version at the same time.
  if ((await sheetVersion(client, sheetId)) !== version) throw appError('version_conflict');
  return edits;
}

/** What the data engine does here. The Comlink proxy of the data worker fits. */
export type EditMerger = {
  mergeEdits(base: Uint8Array, edits: RowEdit[]): Promise<{ bytes: Uint8Array; row_count: number }>;
};

type NextVersion = {
  sheet_id: string;
  version: number;
  bytes: Uint8Array;
  row_count: number;
  edit_ids: string[];
};

/** Removes the file of the next version when an interrupted run left it behind. */
async function removeLeftover(
  client: TampakClient,
  sheetId: string,
  version: number,
): Promise<boolean> {
  const folder = `${await currentUserId(client)}/${sheetId}`;
  const bucket = client.storage.from('data');
  const listed = await bucket.list(folder, { limit: ROWS_PER_REQUEST });
  if (listed.error) throw storageError(listed.error);
  const name = `v${version + 1}.parquet`;
  const file = listed.data.find((f) => f.name === name);
  // A younger file may belong to another tab that is saving right now.
  if (!file?.created_at || Date.now() - Date.parse(file.created_at) < LEFTOVER_FILE_AGE_MS)
    return false;
  if ((await sheetVersion(client, sheetId)) !== version) return false;
  const removed = await bucket.remove([`${folder}/${name}`]);
  return !removed.error;
}

async function publish(client: TampakClient, next: NextVersion): Promise<number> {
  const file = { sheet_id: next.sheet_id, version: next.version + 1, bytes: next.bytes };
  try {
    await uploadParquet(client, file);
  } catch (e) {
    if (
      (e as { code?: string }).code !== 'version_conflict' ||
      !(await removeLeftover(client, next.sheet_id, next.version))
    )
      throw e;
    await uploadParquet(client, file);
  }
  return compactSheet(client, {
    sheet_id: next.sheet_id,
    version: next.version,
    row_count: next.row_count,
    size_bytes: next.bytes.byteLength,
    edit_ids: next.edit_ids,
  });
}

async function readSheet(client: TampakClient, sheetId: string) {
  const version = await sheetVersion(client, sheetId);
  const edits = await listRowEdits(client, sheetId, version);
  return { version, edits };
}

/**
 * Merges the edits into a new Parquet version. Returns `null` when there is nothing to merge. After
 * it, read the dashboard again to get the new `data_version`. On `version_conflict` another tab was
 * first: load the data again. On any error the edits stay stored.
 */
export async function compactRowEdits(
  client: TampakClient,
  engine: EditMerger,
  sheetId: string,
): Promise<{ version: number; row_count: number } | null> {
  const { version, edits } = await readSheet(client, sheetId);
  if (edits.length === 0) return null;
  const base = await downloadParquet(client, { sheet_id: sheetId, version });
  const { bytes, row_count } = await engine.mergeEdits(base, edits);
  const next = await publish(client, {
    sheet_id: sheetId,
    version,
    bytes,
    row_count,
    edit_ids: edits.map((e) => e.id),
  });
  return { version: next, row_count };
}

export type RowReplacement = {
  bytes: Uint8Array;
  row_count: number;
  kept_web_rows: number;
  lost_edited_rows: number;
  ignored_columns: string[];
  unreadable_cells: number;
};

export type RowReplacer = {
  replaceRows(
    base: Uint8Array,
    edits: RowEdit[],
    columns: Column[],
    table: DetectionResult,
  ): Promise<RowReplacement>;
};

export type PreparedReplacement = {
  /** What to tell the user before they confirm. */
  summary: Omit<RowReplacement, 'bytes'>;
  /** Stores exactly what the summary describes, or fails with `version_conflict`. */
  commit(): Promise<{ version: number }>;
};

/**
 * A new upload for one sheet of a dashboard: rows from Excel are replaced, rows added on the web
 * stay. Nothing is stored until `commit`.
 */
export async function prepareRowReplacement(
  client: TampakClient,
  engine: RowReplacer,
  input: { sheet_id: string; columns: Column[]; table: DetectionResult },
): Promise<PreparedReplacement> {
  const { sheet_id, columns, table } = input;
  const { version, edits } = await readSheet(client, sheet_id);
  const base = await downloadParquet(client, { sheet_id, version });
  const { bytes, ...summary } = await engine.replaceRows(base, edits, columns, table);
  return {
    summary,
    async commit() {
      const next = await publish(client, {
        sheet_id,
        version,
        bytes,
        row_count: summary.row_count,
        edit_ids: edits.map((e) => e.id),
      });
      // Where the table was found. Only shown, and the data is already replaced, so a failure here
      // is not reported: the user would be told that nothing changed.
      await client
        .from('sheets')
        .update({ table_area: table.area, header_row: table.header_row })
        .eq('id', sheet_id);
      return { version: next };
    },
  };
}
