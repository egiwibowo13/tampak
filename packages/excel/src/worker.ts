import type { ExcelReader } from '@tampak/core';
import { expose, transfer } from 'comlink';
import { readWorkbook } from './read';
import { buildWorkbook, type ExportSheet } from './write';

const reader: ExcelReader = { readWorkbook };

const api = {
  ...reader,
  exportWorkbook(sheets: ExportSheet[]) {
    const bytes = buildWorkbook(sheets);
    return transfer(bytes, [bytes.buffer]);
  },
};

export type ExcelWorkerApi = typeof api;
expose(api);
