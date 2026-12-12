import { AppError, type InputFile, LIMITS, type RawSheet } from '@tampak/core';
import * as XLSX from 'xlsx';
import { csvToSheet } from './csv';
import { fileError } from './errors';
import { detectFileKind } from './kind';
import { convertSheet } from './sheet';

const CSV_SHEET_NAME = 'Sheet1';

/** `sheetRows` limits reading so that a file with millions of rows does not use up memory. */
const OPTIONS: XLSX.ParsingOptions = {
  dense: true,
  cellNF: true,
  cellDates: false,
  cellText: false,
  cellFormula: false,
  cellStyles: false,
  sheetStubs: false,
  sheetRows: LIMITS.rowCount + 1,
};

/**
 * Reads .xlsx, .xls, .csv (and HTML files named .xls from cashier apps) into `RawSheet`s. The kind
 * is decided from the content of the file. Runs in a Web Worker or in Node.
 */
export async function readWorkbook(file: InputFile): Promise<RawSheet[]> {
  if (file.size > LIMITS.fileSize) throw fileError.tooLarge();
  let buf: ArrayBuffer;
  try {
    buf = await file.arrayBuffer();
  } catch {
    throw fileError.corrupt();
  }
  if (buf.byteLength > LIMITS.fileSize) throw fileError.tooLarge();
  return readBytes(new Uint8Array(buf));
}

/** Core of the reading, separated from `File` so that it is easy to test. */
export function readBytes(data: Uint8Array): RawSheet[] {
  const { kind, text } = detectFileKind(data);

  if (kind === 'csv') return [csvToSheet(text ?? '', CSV_SHEET_NAME)];

  let book: XLSX.WorkBook;
  try {
    if (kind === 'html') {
      // `raw` keeps the content of cells as text: "0812..." does not become a number and dates do not change.
      book = XLSX.read(text, { ...OPTIONS, type: 'string', raw: true });
    } else if (kind === 'xml_excel') {
      book = XLSX.read(text, { ...OPTIONS, type: 'string' });
    } else {
      book = XLSX.read(data, { ...OPTIONS, type: 'array' });
    }
  } catch (e) {
    if (e instanceof AppError) throw e;
    const message = e instanceof Error ? e.message : '';
    if (/password|encrypt/i.test(message)) throw fileError.locked();
    throw fileError.corrupt();
  }

  if (book.SheetNames.length === 0) throw fileError.unsupported();

  const date1904 = is1904(book.Workbook?.WBProps?.date1904);
  return book.SheetNames.map((name, i) => {
    const ws = book.Sheets[name];
    const hidden = Number(book.Workbook?.Sheets?.[i]?.Hidden ?? 0) > 0;
    if (!ws) return { name, index: i, hidden, cells: [], styles: [], merges: [] };
    return convertSheet(ws, name, i, hidden, date1904);
  });
}

function is1904(v: unknown): boolean {
  return v === true || v === 1 || v === '1' || v === 'true';
}
