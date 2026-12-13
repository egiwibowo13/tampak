import { downloadParquet } from '@tampak/api';
import type {
  Column,
  DetectionResult,
  Filter,
  InputFile,
  RawSheet,
  TableRequest,
  WidgetSpec,
} from '@tampak/core';
import type { DataWorkerApi } from '@tampak/data';
import DataWorker from '@tampak/data/worker?worker';
import ExcelWorker from '@tampak/excel/worker?worker';
import { proxy, type Remote, wrap } from 'comlink';
import { requireClient } from './client';

/** A new worker per file, so the memory of a big workbook is given back right away. */
export async function readExcel(file: InputFile): Promise<RawSheet[]> {
  const worker = new ExcelWorker();
  try {
    return await wrap<{ readWorkbook(f: InputFile): Promise<RawSheet[]> }>(worker).readWorkbook(
      file,
    );
  } finally {
    worker.terminate();
  }
}

let data: { worker: Worker; api: Promise<Remote<DataWorkerApi>> } | undefined;

function dataApi(): Promise<Remote<DataWorkerApi>> {
  if (!data) {
    const worker = new DataWorker();
    const api = wrap<DataWorkerApi>(worker);
    data = {
      worker,
      api: api
        .connect(
          proxy((sheetId: string, version: number) =>
            downloadParquet(requireClient(), { sheet_id: sheetId, version }),
          ),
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
