import type { CellValue, Column, TableRow } from '@tampak/core';
import { type CellObject, utils, type WorkSheet, write } from 'xlsx';

export type ExportColumn = Pick<Column, 'id' | 'display_name' | 'type'>;

/** One table, one Excel sheet. `columns` sets the order, `rows` come from `queryTable`. */
export type ExportSheet = {
  name: string;
  columns: ExportColumn[];
  rows: Pick<TableRow, 'values'>[];
};

// Excel draws `,` and `.` with the separators of the reader's computer, so an Indonesian machine
// shows `Rp 1.500.000` from these.
const RUPIAH = '"Rp "#,##0;-"Rp "#,##0';
const DATE = 'dd/mm/yyyy';

const MAX_TEXT = 32767;
const MAX_SHEET_NAME = 31;
const DAY_MS = 86_400_000;
const EPOCH = Date.UTC(1899, 11, 30);
/** Below this serial Excel counts a 29 February 1900 that never existed. */
const FIRST_SAFE_SERIAL = 61;

/**
 * A string cell is never run as a formula, whatever it starts with, so user text is written as is.
 * Nothing in this file may set `f` (formula) or a hyperlink on a cell.
 */
function textCell(value: string): CellObject {
  return { t: 's', v: value.slice(0, MAX_TEXT) };
}

function dateSerial(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const time = Date.UTC(year, month - 1, day);
  if (new Date(time).getUTCDate() !== day) return null;
  const serial = (time - EPOCH) / DAY_MS;
  return serial >= FIRST_SAFE_SERIAL ? serial : null;
}

const isWhole = (n: number) => Math.abs(n - Math.round(n)) < 1e-9;

function numberFormat(value: number, type: ExportColumn['type']): string {
  if (type === 'rupiah') return RUPIAH;
  if (type === 'percent') return isWhole(value * 100) ? '0%' : '0.00%';
  return isWhole(value) ? '#,##0' : '#,##0.00';
}

function toCell(value: CellValue | undefined, type: ExportColumn['type']): CellObject | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (typeof value === 'boolean') return { t: 'b', v: value };
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return undefined;
    // A number in a text column stays unformatted, so a phone or account number gets no separators.
    if (type === 'text' || type === 'date') return { t: 'n', v: value };
    return { t: 'n', v: value, z: numberFormat(value, type) };
  }
  if (type === 'date') {
    const serial = dateSerial(value);
    if (serial !== null) return { t: 'n', v: serial, z: DATE };
  }
  return textCell(value);
}

/** Excel rejects long names, `[]:*?/\`, an apostrophe at either end, "History", and duplicates. */
function sheetName(raw: string, used: Set<string>): string {
  const trimEdges = (s: string) => s.replace(/^['\s]+|['\s]+$/g, '');
  const base =
    trimEdges(
      trimEdges(raw.replace(/[[\]:*?/\\\p{Cc}]/gu, ' ').replace(/\s+/g, ' ')).slice(
        0,
        MAX_SHEET_NAME,
      ),
    ) || 'Data';
  let name = base;
  for (let n = 2; used.has(name.toLowerCase()) || name.toLowerCase() === 'history'; n++) {
    const suffix = ` (${n})`;
    name = `${trimEdges(base.slice(0, MAX_SHEET_NAME - suffix.length))}${suffix}`;
  }
  used.add(name.toLowerCase());
  return name;
}

function displayLength(cell: CellObject | undefined): number {
  if (!cell) return 0;
  if (cell.z === DATE) return 10;
  if (cell.t !== 'n') return String(cell.v).length;
  const digits = Math.round(Math.abs(cell.v as number)).toString().length;
  return digits + Math.floor(digits / 3) + (cell.z === RUPIAH ? 4 : 3);
}

function toSheet({ columns, rows }: ExportSheet): WorkSheet {
  const data: (CellObject | undefined)[][] = [columns.map((c) => textCell(c.display_name))];
  const widths = columns.map((c) => c.display_name.length);
  for (const row of rows) {
    data.push(
      columns.map((column, i) => {
        const cell = toCell(row.values[column.id], column.type);
        const length = displayLength(cell);
        if (length > (widths[i] ?? 0)) widths[i] = length;
        return cell;
      }),
    );
  }
  return {
    // SheetJS leaves a hole as an empty cell, its types just do not say so.
    '!data': data as CellObject[][],
    '!ref': utils.encode_range({
      s: { r: 0, c: 0 },
      e: { r: data.length - 1, c: Math.max(columns.length - 1, 0) },
    }),
    '!cols': widths.map((w) => ({ wch: Math.min(Math.max(w + 2, 8), 60) })),
  };
}

/** Builds an .xlsx file with one sheet per table and returns its bytes. */
export function buildWorkbook(sheets: ExportSheet[]): Uint8Array<ArrayBuffer> {
  if (sheets.length === 0) throw new Error('buildWorkbook needs at least one sheet');
  const book = utils.book_new();
  const used = new Set<string>();
  for (const sheet of sheets) {
    utils.book_append_sheet(book, toSheet(sheet), sheetName(sheet.name, used));
  }
  // `bookSST` stores text as ordinary shared strings, not as the result type of a formula.
  const bytes = write(book, {
    type: 'array',
    bookType: 'xlsx',
    bookSST: true,
    compression: true,
  }) as ArrayBuffer;
  return new Uint8Array(bytes);
}
