import type { TampakClient } from './client.ts';
import { appError, currentUserId, storageError } from './errors.ts';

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
  if (error) throw storageError(error);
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
