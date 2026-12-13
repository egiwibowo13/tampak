import type { TampakClient } from './client.ts';
import { appError, currentUserId, storageError, unwrap } from './errors.ts';

const BUCKET = 'data';

/** Default limit of PostgREST and Storage for one request. */
export const ROWS_PER_REQUEST = 1000;

const parquetPath = (userId: string, sheetId: string, version: number) =>
  `${userId}/${sheetId}/v${version}.parquet`;

/** An existing version is never overwritten. If there is one, the error is `version_conflict`. */
export async function uploadParquet(
  client: TampakClient,
  { sheet_id, version, bytes }: { sheet_id: string; version: number; bytes: Uint8Array },
): Promise<void> {
  const path = parquetPath(await currentUserId(client), sheet_id, version);
  const { error } = await client.storage.from(BUCKET).upload(path, bytes, {
    contentType: 'application/vnd.apache.parquet',
    // OPFS keeps the local copy. An HTTP cache would stay on the computer after data is deleted.
    cacheControl: '0',
    upsert: false,
  });
  // A full quota comes back as a refused upload, the same as any other policy.
  if (error) throw (await isQuotaFull(client)) ? appError('quota_exceeded') : storageError(error);
}

export type StorageUsage = { used_bytes: number; quota_bytes: number };

export async function getStorageUsage(client: TampakClient): Promise<StorageUsage> {
  const rows = unwrap(await client.rpc('storage_usage'));
  const row = rows[0];
  if (!row) throw appError('unknown');
  return row;
}

async function isQuotaFull(client: TampakClient): Promise<boolean> {
  const usage = await getStorageUsage(client).catch(() => null);
  return usage !== null && usage.used_bytes >= usage.quota_bytes;
}

export type Compaction = {
  sheet_id: string;
  /** The version the edits were applied to. */
  version: number;
  row_count: number;
  size_bytes: number;
  edit_ids: string[];
};

/**
 * A SQLSTATE means the database answered and rolled back. Without one, or on a connection error
 * (class 08), it is unknown whether the change was made. TP003 means another tab was first.
 */
const wasRefused = (code: string | undefined) =>
  code !== undefined && /^[0-9A-Z]{5}$/.test(code) && !code.startsWith('08') && code !== 'TP003';

/**
 * Last step of compaction, after the new file is uploaded as `version + 1`. Returns that version and
 * removes the old file. On `version_conflict` another tab was first, and the data must be loaded
 * again. That tab's file is the one stored as `version + 1`, so nothing is removed here. When the
 * database refuses for another reason, the new file is removed so that it can be tried again at once.
 */
export async function compactSheet(client: TampakClient, input: Compaction): Promise<number> {
  const bucket = client.storage.from(BUCKET);
  const userId = await currentUserId(client);
  const response = await client.rpc('compact_sheet', {
    p_sheet_id: input.sheet_id,
    p_version: input.version,
    p_row_count: input.row_count,
    p_size_bytes: input.size_bytes,
    p_edit_ids: input.edit_ids,
  });
  if (wasRefused(response.error?.code))
    await bucket.remove([parquetPath(userId, input.sheet_id, input.version + 1)]);
  const version = unwrap(response);
  // Failing to remove the old file leaves it for `deleteImport`, the data is already correct.
  await bucket.remove([parquetPath(userId, input.sheet_id, input.version)]);
  return version;
}

export async function downloadParquet(
  client: TampakClient,
  { sheet_id, version }: { sheet_id: string; version: number },
): Promise<Uint8Array> {
  const path = parquetPath(await currentUserId(client), sheet_id, version);
  const { data, error } = await client.storage.from(BUCKET).download(path);
  if (error) throw storageError(error);
  return new Uint8Array(await data.arrayBuffer());
}

/** Every version of one sheet. Safe to repeat. */
export async function deleteSheetFiles(client: TampakClient, sheetId: string): Promise<void> {
  const folder = `${await currentUserId(client)}/${sheetId}`;
  const bucket = client.storage.from(BUCKET);
  for (;;) {
    const listed = await bucket.list(folder, { limit: ROWS_PER_REQUEST });
    if (listed.error) throw storageError(listed.error);
    if (listed.data.length === 0) return;
    const removed = await bucket.remove(listed.data.map((f) => `${folder}/${f.name}`));
    if (removed.error) throw storageError(removed.error);
    // Storage answers success with an empty list when a policy rejects the removal.
    if (removed.data.length === 0) throw appError('unknown');
  }
}

/** Ids of the sheets that have a folder in Storage. */
export async function listSheetFolders(client: TampakClient): Promise<string[]> {
  const { data, error } = await client.storage
    .from(BUCKET)
    .list(await currentUserId(client), { limit: ROWS_PER_REQUEST });
  if (error) throw storageError(error);
  return data.map((f) => f.name);
}
