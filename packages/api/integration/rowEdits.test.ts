// Needs the local Supabase stack (Docker). Run with `pnpm test:integration`.
import type { Column, RowEdit, WidgetSpec } from '@tampak/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { type Backup, packBackup, unpackBackup } from '../../data/src/backup.ts';
import { collectBackup, restoreBackup } from '../src/backup.ts';
import {
  createDashboard,
  createImport,
  downloadParquet,
  listDashboards,
  listTemplates,
  readDashboard,
  saveTemplate,
  type TampakClient,
  uploadParquet,
} from '../src/index.ts';
import {
  compactRowEdits,
  type EditMerger,
  listRowEdits,
  newRowKey,
  prepareRowReplacement,
  saveRowEdit,
} from '../src/rowEdits.ts';
import { signUpUser } from './support.ts';

// The merging itself is tested in the browser (packages/data). Here the files are stand ins.
const column: Column = {
  id: 'c_1',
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
const parquet = (text: string) => new TextEncoder().encode(`PAR1${text}PAR1`);
const merger: EditMerger = {
  mergeEdits: async (_, edits: RowEdit[]) => ({
    bytes: parquet(`merged ${edits.length}`),
    row_count: 2 + edits.filter((e) => e.action === 'insert').length,
  }),
};

let a: Awaited<ReturnType<typeof signUpUser>>;
let b: Awaited<ReturnType<typeof signUpUser>>;

beforeAll(async () => {
  a = await signUpUser();
  b = await signUpUser();
});

async function save(client: TampakClient) {
  const saved = await createImport(client, {
    file_name: 'shop.xlsx',
    size_bytes: 100,
    sheets: [
      {
        name: 'Nov',
        table_area: 'A1:A3',
        header_row: 1,
        row_count: 2,
        size_bytes: 12,
        columns: [column],
      },
    ],
  });
  const sheetId = saved.sheets[0]?.id ?? '';
  await uploadParquet(client, { sheet_id: sheetId, version: 1, bytes: parquet('v1') });
  const spec: WidgetSpec = {
    version: 1,
    kind: 'kpi',
    title: 'Total',
    sheet_id: sheetId,
    measures: [{ agg: 'sum', column: 'c_1' }],
  };
  const id = await createDashboard(client, {
    import_id: saved.import_id,
    title: 'Shop',
    pages: [{ title: 'Nov', sheet_id: sheetId, widgets: [spec] }],
  });
  return { sheetId, id };
}

const addRow = (client: TampakClient, sheetId: string, total: number) =>
  saveRowEdit(client, {
    sheet_id: sheetId,
    row_key: newRowKey(),
    action: 'insert',
    data: { c_1: total },
  });

describe('row edits', () => {
  it('saves, lists in order, and compacts into the next version', async () => {
    const { sheetId, id } = await save(a.client);
    expect(await compactRowEdits(a.client, merger, sheetId)).toBeNull();

    const first = await addRow(a.client, sheetId, 1);
    const second = await saveRowEdit(a.client, {
      sheet_id: sheetId,
      row_key: 'r2',
      action: 'update',
      data: { c_1: null },
    });
    expect(await listRowEdits(a.client, sheetId, 1)).toEqual([first, second]);
    await expect(listRowEdits(a.client, sheetId, 2)).rejects.toMatchObject({
      code: 'version_conflict',
    });

    expect(await compactRowEdits(a.client, merger, sheetId)).toEqual({ version: 2, row_count: 3 });
    expect(await listRowEdits(a.client, sheetId, 2)).toEqual([]);
    expect((await readDashboard(a.client, id)).sheets[0]).toMatchObject({
      data_version: 2,
      row_count: 3,
    });
    expect(await downloadParquet(a.client, { sheet_id: sheetId, version: 2 })).toEqual(
      parquet('merged 2'),
    );
  });

  it('keeps the edits when a file for the next version was just uploaded by another tab', async () => {
    const { sheetId } = await save(a.client);
    await uploadParquet(a.client, { sheet_id: sheetId, version: 2, bytes: parquet('other') });
    await addRow(a.client, sheetId, 1);
    await expect(compactRowEdits(a.client, merger, sheetId)).rejects.toMatchObject({
      code: 'version_conflict',
    });
    expect(await listRowEdits(a.client, sheetId, 1)).toHaveLength(1);
    expect(await downloadParquet(a.client, { sheet_id: sheetId, version: 2 })).toEqual(
      parquet('other'),
    );
  });

  it('can be repeated right away after the database refused the new version', async () => {
    const { sheetId } = await save(a.client);
    await addRow(a.client, sheetId, 1);
    // A row count the table does not accept, so the file is uploaded but not taken.
    const refused: EditMerger = {
      mergeEdits: async () => ({ bytes: parquet('refused'), row_count: -1 }),
    };
    await expect(compactRowEdits(a.client, refused, sheetId)).rejects.toThrow();
    expect(await compactRowEdits(a.client, merger, sheetId)).toEqual({ version: 2, row_count: 3 });
  });

  it('counts a replacement as stored even if noting the table position fails', async () => {
    const { sheetId, id } = await save(a.client);
    const prepared = await prepareRowReplacement(
      a.client,
      {
        replaceRows: async () => ({
          bytes: parquet('replaced'),
          row_count: 4,
          kept_web_rows: 0,
          lost_edited_rows: 0,
          ignored_columns: [],
          unreadable_cells: 0,
        }),
      },
      {
        sheet_id: sheetId,
        columns: [column],
        table: { area: 'B2:B9', header_row: -1 } as Parameters<
          typeof prepareRowReplacement
        >[2]['table'],
      },
    );
    expect(await prepared.commit()).toEqual({ version: 2 });
    expect((await readDashboard(a.client, id)).sheets[0]).toMatchObject({ data_version: 2 });
  });

  it('stores a new upload only on commit, and only if nothing was compacted meanwhile', async () => {
    const { sheetId, id } = await save(a.client);
    await addRow(a.client, sheetId, 5);
    const replacer = {
      replaceRows: async (_: Uint8Array, edits: RowEdit[]) => ({
        bytes: parquet('replaced'),
        row_count: 4,
        kept_web_rows: edits.length,
        lost_edited_rows: 0,
        ignored_columns: [],
        unreadable_cells: 0,
      }),
    };
    const table = { area: 'B2:B9', header_row: 2 } as Parameters<
      typeof prepareRowReplacement
    >[2]['table'];
    const input = { sheet_id: sheetId, columns: [column], table };

    const stale = await prepareRowReplacement(a.client, replacer, input);
    const prepared = await prepareRowReplacement(a.client, replacer, input);
    expect(prepared.summary).toMatchObject({ row_count: 4, kept_web_rows: 1 });
    expect((await readDashboard(a.client, id)).sheets[0]?.data_version).toBe(1);

    expect(await prepared.commit()).toEqual({ version: 2 });
    await expect(stale.commit()).rejects.toMatchObject({ code: 'version_conflict' });
    expect((await readDashboard(a.client, id)).sheets[0]).toMatchObject({
      data_version: 2,
      row_count: 4,
      table_area: 'B2:B9',
      header_row: 2,
    });
    expect(await listRowEdits(a.client, sheetId, 2)).toEqual([]);
  });

  it('keeps users apart', async () => {
    const { sheetId } = await save(a.client);
    await addRow(a.client, sheetId, 1);
    await expect(addRow(b.client, sheetId, 9)).rejects.toMatchObject({ code: 'invalid_request' });
    await expect(listRowEdits(b.client, sheetId, 1)).rejects.toMatchObject({ code: 'not_found' });
    await expect(compactRowEdits(b.client, merger, sheetId)).rejects.toMatchObject({
      code: 'not_found',
    });
    expect(await listRowEdits(a.client, sheetId, 1)).toHaveLength(1);
  });
});

describe('backup', () => {
  it('restores dashboards, pending edits, and templates into another account', async () => {
    const source = await signUpUser();
    const target = await signUpUser();
    const { sheetId } = await save(source.client);
    const first = await addRow(source.client, sheetId, 1);
    const second = await addRow(source.client, sheetId, 2);
    const template: Backup['templates'][number]['template'] = {
      id: 'mine',
      version: 1,
      name: 'Mine',
      industry: 'x',
      description: 'x',
      columns: [{ key: 'total', name: 'Total', type: 'rupiah', role: 'value', required: true }],
      dashboard: {
        pages: [{ title: 'p', widgets: [{ version: 1, kind: 'table', title: 't', measures: [] }] }],
      },
    };
    await saveTemplate(source.client, { fingerprint: 'f1', template });

    const { contents, skipped_widgets } = await collectBackup(source.client);
    expect(skipped_widgets).toBe(0);
    const unpacked = unpackBackup(packBackup(contents));

    expect(await restoreBackup(target.client, unpacked)).toEqual({ dashboards: 1, templates: 1 });
    const [summary] = await listDashboards(target.client);
    const restored = await readDashboard(target.client, summary?.id ?? '');
    const sheet = restored.sheets[0];
    expect(sheet?.id).not.toBe(sheetId);
    expect(sheet?.columns).toEqual([column]);
    expect(restored.pages[0]?.widgets[0]?.spec?.sheet_id).toBe(sheet?.id);
    expect(await downloadParquet(target.client, { sheet_id: sheet?.id ?? '', version: 1 })).toEqual(
      parquet('v1'),
    );
    expect(
      (await listRowEdits(target.client, sheet?.id ?? '', 1)).map((e) => [e.row_key, e.data]),
    ).toEqual([first, second].map((e) => [e.row_key, e.data]));
    expect(await listTemplates(target.client)).toEqual([{ fingerprint: 'f1', template }]);

    // Restoring again only adds.
    expect(await restoreBackup(target.client, unpacked)).toEqual({ dashboards: 1, templates: 0 });
    expect(await listDashboards(target.client)).toHaveLength(2);
  });

  it('adds nothing when a dashboard cannot be restored', async () => {
    const source = await signUpUser();
    const target = await signUpUser();
    await save(source.client);
    await save(source.client);
    const { contents } = await collectBackup(source.client);
    const second = contents.dashboards[1];
    if (second) second.title = 'x'.repeat(200);
    await expect(restoreBackup(target.client, contents)).rejects.toMatchObject({
      code: 'invalid_request',
    });
    expect(await listDashboards(target.client)).toEqual([]);
    expect((await target.client.from('imports').select('id')).data).toEqual([]);
  });
});
