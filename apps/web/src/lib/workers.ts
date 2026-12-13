import type {
  Column,
  DetectionResult,
  Filter,
  InputFile,
  RawSheet,
  RowEdit,
  TableRequest,
  TableRow,
  WidgetSpec,
} from '@tampak/core';
import type { DataWorkerApi } from '@tampak/data';
import DataWorker from '@tampak/data/worker?worker';
import type { ExcelWorkerApi } from '@tampak/excel/worker';
import ExcelWorker from '@tampak/excel/worker?worker';
import { proxy, type Remote, wrap } from 'comlink';
import { sheetEdits, sheetFile } from './offline';

/** A new worker per file, so the memory of a big workbook is given back right away. */
async function withExcel<T>(run: (api: Remote<ExcelWorkerApi>) => Promise<T>): Promise<T> {
  const worker = new ExcelWorker();
  try {
    return await run(wrap<ExcelWorkerApi>(worker));
  } finally {
    worker.terminate();
  }
}

export const readExcel = (file: InputFile): Promise<RawSheet[]> =>
  withExcel((api) => api.readWorkbook(file));

/** The bytes of an .xlsx file with one sheet per table. */
export const writeExcel = (sheets: Parameters<ExcelWorkerApi['exportWorkbook']>[0]) =>
  withExcel((api) => api.exportWorkbook(sheets));

let data: { worker: Worker; api: Promise<Remote<DataWorkerApi>> } | undefined;

/** Sheets that only exist in this tab (the demo). Nothing is asked of the server for them. */
const localSheets = new Map<string, Uint8Array>();
export const keepLocalSheet = (sheetId: string, bytes: Uint8Array) =>
  localSheets.set(sheetId, bytes);

export function dataApi(): Promise<Remote<DataWorkerApi>> {
  if (!data) {
    const worker = new DataWorker();
    const api = wrap<DataWorkerApi>(worker);
    data = {
      worker,
      api: api
        .connect(
          proxy(async (sheetId: string, version: number) => {
            return localSheets.get(sheetId) ?? sheetFile(sheetId, version);
          }),
          proxy(async (sheetId: string, version: number) => {
            return localSheets.has(sheetId) ? [] : sheetEdits(sheetId, version);
          }),
        )
        .then(() => api),
    };
  }
  return data.api;
}

/** Loaded rows stay in the worker's memory, so it is thrown away when the user changes. */
export function resetDataWorker(): void {
  data?.worker.terminate();
  data = undefined;
}

export const toParquet = async (result: DetectionResult, columns: Column[]) =>
  (await dataApi()).toParquet(result, columns);

export async function readWidget(
  sheetId: string,
  version: number,
  spec: WidgetSpec,
  filters: Filter[],
) {
  const api = await dataApi();
  await api.loadSheet(sheetId, version);
  // Saved specs carry the sheet they were made for, the loaded file decides.
  return api.queryWidget({ ...spec, sheet_id: sheetId }, filters);
}

export async function readTable(sheetId: string, version: number, request: TableRequest) {
  const api = await dataApi();
  await api.loadSheet(sheetId, version);
  return api.queryTable(sheetId, request);
}

/** Shows edits just saved on a loaded sheet. */
export async function applyEdits(sheetId: string, edits: RowEdit[]) {
  await (await dataApi()).applyEdits(sheetId, edits);
}

/** The most rows the data engine hands out in one call. */
const ROWS_PER_PAGE = 1000;

export async function readAllRows(sheetId: string, version: number): Promise<TableRow[]> {
  const rows: TableRow[] = [];
  for (;;) {
    const page = await readTable(sheetId, version, { offset: rows.length, limit: ROWS_PER_PAGE });
    rows.push(...page.rows);
    if (page.rows.length === 0 || rows.length >= page.total_rows) return rows;
  }
}
