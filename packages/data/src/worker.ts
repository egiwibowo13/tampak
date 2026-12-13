import type {
  Column,
  DetectionResult,
  Filter,
  RowEdit,
  TableRequest,
  WidgetSpec,
} from '@tampak/core';
import { expose, transfer } from 'comlink';
import {
  createDataEngine,
  type DownloadSheet,
  type ListEdits,
  type TableEngine,
} from './dataEngine';
import { loadEngine } from './engine';

let engine: TableEngine | undefined;

function ready(): TableEngine {
  if (!engine) throw new Error('connect() must be called first');
  return engine;
}

const api = {
  /** Downloads happen on the main thread, where the session lives. Pass a Comlink proxy. */
  connect(download: DownloadSheet, listEdits?: ListEdits) {
    engine = createDataEngine(download, loadEngine, listEdits);
  },
  applyEdits: (sheetId: string, edits: RowEdit[]) => ready().applyEdits(sheetId, edits),
  async mergeEdits(base: Uint8Array, edits: RowEdit[]) {
    const merged = await ready().mergeEdits(base, edits);
    return transfer(merged, [merged.bytes.buffer]);
  },
  async replaceRows(base: Uint8Array, edits: RowEdit[], columns: Column[], table: DetectionResult) {
    const replaced = await ready().replaceRows(base, edits, columns, table);
    return transfer(replaced, [replaced.bytes.buffer]);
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
