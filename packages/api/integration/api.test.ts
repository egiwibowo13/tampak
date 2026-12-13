// Needs the local Supabase stack (Docker). Run with `pnpm test:integration`.
import type { Column, WidgetSpec } from '@tampak/core';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  cleanupLeftovers,
  compactSheet,
  createDashboard,
  createImport,
  deleteDashboard,
  downloadParquet,
  getStorageUsage,
  listDashboards,
  type NewImport,
  readDashboard,
  renameDashboard,
  type TampakClient,
  uploadParquet,
} from '../src/index.ts';
import { setQuota, signUpUser } from './support.ts';

const column: Column = {
  id: 'c_total',
  source_column: 'A',
  original_name: 'Total',
  display_name: 'Total',
  type: 'rupiah',
  role: 'value',
  aggregation: 'sum',
  text_format: { decimal: ',', date_order: 'day_first' },
  position: 0,
  confidence: 90,
};

const newImport: NewImport = {
  file_name: 'shop.xlsx',
  size_bytes: 100,
  sheets: [
    {
      name: 'Nov',
      table_area: 'A1:A3',
      header_row: 1,
      row_count: 2,
      size_bytes: 4,
      columns: [column],
    },
  ],
};

const bytes = new Uint8Array([80, 65, 82, 49]);

let a: Awaited<ReturnType<typeof signUpUser>>;
let b: Awaited<ReturnType<typeof signUpUser>>;

beforeAll(async () => {
  a = await signUpUser();
  b = await signUpUser();
});

async function save(client: TampakClient) {
  const saved = await createImport(client, newImport);
  const sheetId = saved.sheets[0]?.id ?? '';
  await uploadParquet(client, { sheet_id: sheetId, version: 1, bytes });
  const spec: WidgetSpec = {
    version: 1,
    kind: 'kpi',
    title: 'Total',
    sheet_id: sheetId,
    measures: [{ agg: 'sum', column: 'c_total' }],
  };
  const input = {
    import_id: saved.import_id,
    title: 'Shop',
    pages: [{ title: 'Nov', sheet_id: sheetId, widgets: [spec] }],
  };
  return { saved, sheetId, spec, input, id: await createDashboard(client, input) };
}

describe('saving and reading', () => {
  it('saves, lists, reads, renames, and deletes a dashboard with its files', async () => {
    const { sheetId, spec, input, id } = await save(a.client);

    expect(await createDashboard(a.client, input)).toBe(id);
    expect(await listDashboards(a.client)).toMatchObject([
      { id, title: 'Shop', file_name: 'shop.xlsx', sheets: [{ name: 'Nov', row_count: 2 }] },
    ]);

    const dashboard = await readDashboard(a.client, id);
    expect(dashboard.sheets[0]?.columns).toEqual([column]);
    expect(dashboard.pages[0]?.widgets[0]?.spec).toEqual(spec);
    expect(await downloadParquet(a.client, { sheet_id: sheetId, version: 1 })).toEqual(bytes);

    await renameDashboard(a.client, id, '  Shop 2  ');
    expect((await readDashboard(a.client, id)).title).toBe('Shop 2');

    await deleteDashboard(a.client, id);
    await deleteDashboard(a.client, id);
    expect(await listDashboards(a.client)).toEqual([]);
    await expect(
      downloadParquet(a.client, { sheet_id: sheetId, version: 1 }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });

  it('never overwrites a version', async () => {
    const { sheetId, id } = await save(a.client);
    await expect(
      uploadParquet(a.client, { sheet_id: sheetId, version: 1, bytes }),
    ).rejects.toMatchObject({ code: 'version_conflict' });
    await deleteDashboard(a.client, id);
  });

  it('shows nothing for an interrupted save, and cleans it up after a day', async () => {
    const saved = await createImport(a.client, newImport);
    const sheetId = saved.sheets[0]?.id ?? '';
    await uploadParquet(a.client, { sheet_id: sheetId, version: 1, bytes });
    expect(await listDashboards(a.client)).toEqual([]);

    await cleanupLeftovers(a.client);
    expect(await downloadParquet(a.client, { sheet_id: sheetId, version: 1 })).toEqual(bytes);

    await cleanupLeftovers(a.client, new Date(Date.now() + 25 * 60 * 60 * 1000));
    await expect(
      downloadParquet(a.client, { sheet_id: sheetId, version: 1 }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('quota and compaction', () => {
  it('reports usage and refuses uploads when the quota is full', async () => {
    const { client, id } = await signUpUser();
    const first = await createImport(client, newImport);
    const sheetId = first.sheets[0]?.id ?? '';
    await uploadParquet(client, { sheet_id: sheetId, version: 1, bytes });
    expect(await getStorageUsage(client)).toEqual({ used_bytes: 4, quota_bytes: 15 * 1024 * 1024 });

    // Users cannot change their quota, so the test does it as the database owner.
    setQuota(id, 0);
    await expect(
      uploadParquet(client, { sheet_id: sheetId, version: 2, bytes }),
    ).rejects.toMatchObject({ code: 'quota_exceeded' });
  });

  it('switches to the new version once, and removes the old file', async () => {
    const { sheetId, id } = await save(a.client);
    const next = { sheet_id: sheetId, version: 1, row_count: 3, size_bytes: 4, edit_ids: [] };
    await uploadParquet(a.client, { sheet_id: sheetId, version: 2, bytes });
    expect(await compactSheet(a.client, next)).toBe(2);
    await expect(compactSheet(a.client, next)).rejects.toMatchObject({ code: 'version_conflict' });
    expect(await downloadParquet(a.client, { sheet_id: sheetId, version: 2 })).toEqual(bytes);
    await expect(
      downloadParquet(a.client, { sheet_id: sheetId, version: 1 }),
    ).rejects.toMatchObject({ code: 'not_found' });
    await deleteDashboard(a.client, id);
  });
});

describe('another user', () => {
  it('cannot reach the dashboard or the files', async () => {
    const { sheetId, id } = await save(a.client);
    const path = `${a.id}/${sheetId}/v1.parquet`;
    const own = `${b.id}/${sheetId}/v1.parquet`;
    const bucket = b.client.storage.from('data');

    await expect(readDashboard(b.client, id)).rejects.toMatchObject({ code: 'not_found' });
    await expect(renameDashboard(b.client, id, 'x')).rejects.toMatchObject({ code: 'not_found' });
    await deleteDashboard(b.client, id);

    expect((await bucket.list(`${a.id}/${sheetId}`)).data).toEqual([]);
    expect((await bucket.download(path)).error).not.toBeNull();
    expect((await bucket.createSignedUrl(path, 60)).error).not.toBeNull();
    expect((await bucket.createSignedUploadUrl(own)).error).not.toBeNull();
    expect((await bucket.upload(path, bytes, { upsert: true })).error).not.toBeNull();
    expect((await bucket.update(path, bytes)).error).not.toBeNull();
    expect((await bucket.upload(own, bytes)).error).not.toBeNull();
    expect(
      (await bucket.upload(`${b.id}/../${a.id}/${sheetId}/v2.parquet`, bytes)).error,
    ).not.toBeNull();
    expect((await bucket.move(path, own)).error).not.toBeNull();
    expect((await bucket.copy(path, own)).error).not.toBeNull();
    await bucket.remove([path]);

    expect(await downloadParquet(a.client, { sheet_id: sheetId, version: 1 })).toEqual(bytes);
    expect((await readDashboard(a.client, id)).title).toBe('Shop');
    await deleteDashboard(a.client, id);
  });
});
