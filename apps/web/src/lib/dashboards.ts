/** Reading dashboards, from the server or, without internet, from what this browser kept. */
import { type Dashboard, type DashboardSummary, listDashboards, readDashboard } from '@tampak/api';
import { AppError } from '@tampak/core';
import { requireClient } from './client';
import { openDashboard } from './edits';
import {
  dropCopy,
  filePath,
  isNetworkError,
  keepCopy,
  listCopies,
  readCopy,
  sheetEdits,
  sheetFile,
} from './offline';

/** `offline`: this is the copy on this device, which cannot be changed. */
export type Loaded<T> = T & { offline: boolean };

const PREFIX = 'dashboard/';

/** Keeps everything needed to read this dashboard later, also the pages not looked at yet. */
async function keepDashboard(userId: string, dashboard: Dashboard): Promise<void> {
  for (const sheet of dashboard.sheets) {
    if (!(await readCopy(userId, filePath(sheet.id, sheet.data_version))))
      await sheetFile(sheet.id, sheet.data_version);
    await sheetEdits(sheet.id, sheet.data_version);
  }
  // Written last, so a dashboard is only offered offline when its data is there.
  await keepCopy(userId, `${PREFIX}${dashboard.id}`, JSON.stringify(dashboard));
  for (const sheet of dashboard.sheets)
    for (const path of await listCopies(userId, `sheet/${sheet.id}/`))
      if (
        !path.endsWith(`v${sheet.data_version}.parquet`) &&
        !path.endsWith(`v${sheet.data_version}`)
      )
        await dropCopy(userId, path);
  // The service worker also keeps the data engine, so the charts work without internet.
  void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage('keep-engine'));
}

async function keptDashboard(userId: string, path: string): Promise<Dashboard | undefined> {
  return (await readCopy(userId, path))?.json() as Promise<Dashboard> | undefined;
}

async function dropDashboard(userId: string, path: string): Promise<void> {
  const dashboard = await keptDashboard(userId, path);
  for (const sheet of dashboard?.sheets ?? [])
    for (const file of await listCopies(userId, `sheet/${sheet.id}/`)) await dropCopy(userId, file);
  await dropCopy(userId, path);
}

export async function loadDashboard(userId: string, id: string): Promise<Loaded<Dashboard>> {
  if (navigator.onLine) {
    try {
      const dashboard = await openDashboard(id);
      // In the background: the page does not wait for the copy.
      void keepDashboard(userId, dashboard).catch(() => {});
      return { ...dashboard, offline: false };
    } catch (e) {
      // Deleted elsewhere: the copy goes too.
      if (e instanceof AppError && e.code === 'not_found')
        await dropDashboard(userId, `${PREFIX}${id}`);
      if (!isNetworkError(e)) throw e;
    }
  }
  const kept = await keptDashboard(userId, `${PREFIX}${id}`);
  if (!kept)
    throw new AppError(
      'network',
      'Dashboard ini belum tersimpan di perangkat ini. Sambungkan internet, lalu buka lagi.',
    );
  return { ...kept, offline: true };
}

/** Updates the copy of a dashboard after its data changed on this device. */
export async function refreshCopy(userId: string, id: string): Promise<void> {
  await keepDashboard(userId, await readDashboard(requireClient(), id));
}

export async function loadDashboardList(
  userId: string,
): Promise<Loaded<{ items: DashboardSummary[] }>> {
  if (navigator.onLine) {
    try {
      const items = await listDashboards(requireClient());
      const live = new Set(items.map((d) => `${PREFIX}${d.id}`));
      for (const path of await listCopies(userId, PREFIX))
        if (!live.has(path)) await dropDashboard(userId, path);
      return { items, offline: false };
    } catch (e) {
      if (!isNetworkError(e)) throw e;
    }
  }
  const kept = await Promise.all(
    (await listCopies(userId, PREFIX)).map((path) => keptDashboard(userId, path)),
  );
  const items = kept
    .filter((d): d is Dashboard => d !== undefined)
    .map(({ id, title, file_name, created_at, updated_at, sheets }) => ({
      id,
      title,
      file_name,
      created_at,
      updated_at,
      sheets: sheets.map(({ name, row_count }) => ({ name, row_count })),
    }))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return { items, offline: true };
}
