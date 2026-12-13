import {
  AppError,
  type DetectionResult,
  type ErrorBody,
  type RowEdit,
  readAppError,
  type TablePage,
} from '@tampak/core';
import { proxy, type Remote, wrap } from 'comlink';
import type { DataWorkerApi } from '../../src';
import type { Harness } from './worker';

declare global {
  interface Window {
    harness: Remote<Harness>;
    violations: string[];
    throughWorker(
      result: DetectionResult,
      stored: RowEdit,
      later: RowEdit,
    ): Promise<{ table: TablePage; merged: number; kept: number; error: ErrorBody | null }>;
  }
}

window.violations = [];
document.addEventListener('securitypolicyviolation', (e) => {
  window.violations.push(`${e.effectiveDirective} ${e.blockedURI}`);
});
window.harness = wrap<Harness>(
  new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }),
);

/** The worker the app uses, with downloads and edits coming from the main thread as there. */
window.throughWorker = async (result, stored, later) => {
  const worker = new Worker(new URL('../../src/worker.ts', import.meta.url), { type: 'module' });
  const api = wrap<DataWorkerApi>(worker);
  const id = stored.sheet_id;
  let file = new Uint8Array();
  let failure: AppError | undefined;
  await api.connect(
    proxy(async () => file.slice()),
    proxy(async () => {
      if (failure) throw failure;
      return [stored];
    }),
  );
  file = new Uint8Array(await api.toParquet(result, result.columns));
  await api.loadSheet(id, 1);
  await api.applyEdits(id, [later]);
  const table = await api.queryTable(id, { offset: 0, limit: 10 });
  const merged = await api.mergeEdits(file, [stored, later]);
  const replaced = await api.replaceRows(file, [later], result.columns, result);
  failure = new AppError('version_conflict', 'changed');
  const error = await api.loadSheet(id, 2).then(() => null, readAppError);
  worker.terminate();
  return { table, merged: merged.row_count, kept: replaced.kept_web_rows, error };
};
