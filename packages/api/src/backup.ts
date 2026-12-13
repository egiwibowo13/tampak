/**
 * What goes into a backup, and how it comes back. The `.zip` itself is written and read by
 * `@tampak/data/backup`. API keys and AI usage are not part of a backup.
 */
import type { CellValue, Column, Template, WidgetSpec } from '@tampak/core';
import type { TampakClient } from './client.ts';
import { createDashboard, listDashboards, readDashboard } from './dashboard.ts';
import { appError, ensureOk, unwrap } from './errors.ts';
import { createImport, deleteImport } from './imports.ts';
import { downloadParquet, getStorageUsage, uploadParquet } from './parquet.ts';
import { listRowEdits } from './rowEdits.ts';
import { listTemplates, saveTemplate } from './templates.ts';

const EDITS_PER_INSERT = 500;

export type BackupContents = {
  /** Oldest first, so that restoring keeps their order. */
  dashboards: {
    title: string;
    file_name: string;
    size_bytes: number;
    sheets: {
      id: string;
      name: string;
      table_area: string;
      header_row: number;
      row_count: number;
      columns: Column[];
      edits: { row_key: string; action: 'update' | 'insert'; data: Record<string, CellValue> }[];
      bytes: Uint8Array;
    }[];
    pages: { title: string; sheet_id: string; widgets: WidgetSpec[] }[];
  }[];
  templates: { fingerprint: string; template: Template }[];
};

/**
 * Everything of the signed in user. `skipped_widgets` counts charts this app version cannot read. On
 * `version_conflict` data changed while reading, and the backup can be started again.
 */
export async function collectBackup(
  client: TampakClient,
): Promise<{ contents: BackupContents; skipped_widgets: number }> {
  const summaries = (await listDashboards(client)).reverse();
  const sizes = new Map(
    unwrap(await client.from('imports').select('id, size_bytes')).map((i) => [i.id, i.size_bytes]),
  );
  let skipped_widgets = 0;
  const dashboards: BackupContents['dashboards'] = [];
  for (const { id } of summaries) {
    const dashboard = await readDashboard(client, id);
    const sheets: BackupContents['dashboards'][number]['sheets'] = [];
    for (const sheet of dashboard.sheets) {
      const version = sheet.data_version;
      // Edits first: if the sheet is compacted in between, the download fails instead of the backup
      // losing those edits.
      const edits = await listRowEdits(client, sheet.id, version);
      sheets.push({
        id: sheet.id,
        name: sheet.name,
        table_area: sheet.table_area,
        header_row: sheet.header_row,
        row_count: sheet.row_count,
        columns: sheet.columns,
        edits: edits.map(({ row_key, action, data }) => ({ row_key, action, data })),
        bytes: await downloadParquet(client, { sheet_id: sheet.id, version }),
      });
    }
    dashboards.push({
      title: dashboard.title,
      file_name: dashboard.file_name,
      size_bytes: sizes.get(dashboard.import_id) ?? 0,
      sheets,
      pages: dashboard.pages.map((page) => ({
        title: page.title,
        sheet_id: page.sheet_id,
        widgets: page.widgets.flatMap(({ spec }) => {
          if (spec) return [{ ...spec, sheet_id: page.sheet_id }];
          skipped_widgets++;
          return [];
        }),
      })),
    });
  }
  return { contents: { dashboards, templates: await listTemplates(client) }, skipped_widgets };
}

async function restoreDashboard(
  client: TampakClient,
  dashboard: BackupContents['dashboards'][number],
  created: string[],
): Promise<void> {
  const saved = await createImport(client, {
    file_name: dashboard.file_name,
    size_bytes: dashboard.size_bytes,
    sheets: dashboard.sheets.map((s) => ({
      name: s.name,
      table_area: s.table_area,
      header_row: s.header_row,
      row_count: s.row_count,
      size_bytes: s.bytes.byteLength,
      columns: s.columns,
    })),
  });
  created.push(saved.import_id);

  const ids = new Map<string, string>();
  for (const [i, sheet] of dashboard.sheets.entries()) {
    const sheet_id = saved.sheets[i]?.id as string;
    ids.set(sheet.id, sheet_id);
    await uploadParquet(client, { sheet_id, version: 1, bytes: sheet.bytes });
    // One insert keeps the order: `created_at` is set per row.
    for (let from = 0; from < sheet.edits.length; from += EDITS_PER_INSERT) {
      const batch = sheet.edits.slice(from, from + EDITS_PER_INSERT);
      ensureOk(await client.from('row_edits').insert(batch.map((e) => ({ ...e, sheet_id }))));
    }
  }

  const newId = (old: string) => {
    const id = ids.get(old);
    if (!id) throw appError('invalid_request');
    return id;
  };
  await createDashboard(client, {
    import_id: saved.import_id,
    title: dashboard.title,
    pages: dashboard.pages.map((p) => ({
      title: p.title,
      sheet_id: newId(p.sheet_id),
      widgets: p.widgets.map((w) => ({ ...w, sheet_id: newId(w.sheet_id) })),
    })),
  });
}

/**
 * Adds the backup to the account. Nothing that is already there is changed or removed, so restoring
 * twice gives every dashboard twice, and a personal template that exists keeps its current form. If
 * a dashboard fails, the ones added by this call are removed again.
 */
export async function restoreBackup(
  client: TampakClient,
  contents: BackupContents,
): Promise<{ dashboards: number; templates: number }> {
  const needed = contents.dashboards
    .flatMap((d) => d.sheets)
    .reduce((sum, s) => sum + s.bytes.byteLength, 0);
  const usage = await getStorageUsage(client);
  if (needed > 0 && usage.used_bytes + needed > usage.quota_bytes) throw appError('quota_exceeded');

  const created: string[] = [];
  try {
    for (const dashboard of contents.dashboards) await restoreDashboard(client, dashboard, created);

    const existing = new Set((await listTemplates(client)).map((t) => t.fingerprint));
    let templates = 0;
    for (const entry of contents.templates) {
      if (existing.has(entry.fingerprint)) continue;
      await saveTemplate(client, entry);
      existing.add(entry.fingerprint);
      templates++;
    }
    return { dashboards: created.length, templates };
  } catch (e) {
    // What cannot be removed here has no dashboard or is removed by `cleanupLeftovers`.
    for (const id of created) await deleteImport(client, id).catch(() => {});
    throw e;
  }
}
