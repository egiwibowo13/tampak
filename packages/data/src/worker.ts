import type { Column, DetectionResult, Filter, TableRequest, WidgetSpec } from '@tampak/core';
import { expose, transfer } from 'comlink';
import { createDataEngine, type DownloadSheet, type TableEngine } from './dataEngine';

let engine: TableEngine | undefined;

function ready(): TableEngine {
  if (!engine) throw new Error('connect() must be called first');
  return engine;
}

const api = {
  /** Downloads happen on the main thread, where the session lives. Pass a Comlink proxy. */
  connect(download: DownloadSheet) {
    engine = createDataEngine(download);
  },
  async toParquet(result: DetectionResult, columns: Column[]) {
    const bytes = await ready().toParquet(result, columns);
    return transfer(bytes, [bytes.buffer]);
  },
  loadSheet: (sheetId: string, version: number) => ready().loadSheet(sheetId, version),
  queryWidget: (spec: WidgetSpec, filters: Filter[]) => ready().queryWidget(spec, filters),
  queryTable: (sheetId: string, request: TableRequest) => ready().queryTable(sheetId, request),
};

export type DataWorkerApi = typeof api;
expose(api);
