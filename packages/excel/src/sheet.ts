import {
  type CellRange,
  type CellStyle,
  type CellValue,
  LIMITS,
  type RawSheet,
  readFormat,
  serialToDate,
  serialToTime,
} from '@tampak/core';
import type { CellObject, WorkSheet } from 'xlsx';
import { SSF } from 'xlsx';
import { fileError } from './errors';

type ConvertedCell = { value: CellValue; style: CellStyle | null };

function formatText(z: CellObject['z']): string | undefined {
  if (typeof z === 'number') return SSF.get_table()[z];
  return z;
}

const EMPTY: ConvertedCell = { value: null, style: null };

function convertCell(cell: CellObject | undefined, date1904: boolean): ConvertedCell {
  if (!cell) return EMPTY;
  switch (cell.t) {
    case 'e':
      return { value: null, style: 'error' };
    case 'b':
      return { value: Boolean(cell.v), style: 'general' };
    case 's': {
      const v = cell.v;
      if (typeof v !== 'string' || v.trim() === '') return EMPTY;
      return { value: v, style: 'general' };
    }
    case 'n': {
      const v = cell.v;
      if (typeof v !== 'number' || !Number.isFinite(v)) return EMPTY;
      const format = readFormat(formatText(cell.z));
      // If it cannot be converted (for example serial 60 or out of range), the number is kept as is.
      if (format.style === 'date') {
        const d = serialToDate(v, date1904);
        return d === null ? { value: v, style: 'general' } : { value: d, style: 'date' };
      }
      if (format.style === 'time') {
        const t = serialToTime(v, format.elapsed);
        return t === null ? { value: v, style: 'general' } : { value: t, style: 'time' };
      }
      return { value: v, style: format.style };
    }
    default:
      // Empty styled cell ('z') or an unknown type.
      return EMPTY;
  }
}

/**
 * SheetJS sheet (`dense` mode) to `RawSheet`. The area is counted from filled cells, not `!ref`.
 * The value of a merged cell is not copied to the other cells.
 */
export function convertSheet(
  ws: WorkSheet,
  name: string,
  index: number,
  hidden: boolean,
  date1904: boolean,
): RawSheet {
  const data = (ws['!data'] ?? []) as (CellObject | undefined)[][];
  // A hidden sheet is skipped, so its size must not make the whole file fail.
  if (hidden && data.length > LIMITS.rowCount) {
    return { name, index, hidden, cells: [], styles: [], merges: [] };
  }
  const cells: CellValue[][] = [];
  const styles: (CellStyle | null)[][] = [];
  let rowCount = 0;

  for (let r = 0; r < data.length; r++) {
    const source = data[r];
    const values: CellValue[] = [];
    const rowStyles: (CellStyle | null)[] = [];
    if (source) {
      let end = -1;
      for (let c = 0; c < source.length; c++) {
        const converted = convertCell(source[c], date1904);
        values.push(converted.value);
        rowStyles.push(converted.style);
        if (converted.style !== null) end = c;
      }
      values.length = end + 1;
      rowStyles.length = end + 1;
      if (end >= 0) rowCount = r + 1;
    }
    cells.push(values);
    styles.push(rowStyles);
  }
  cells.length = rowCount;
  styles.length = rowCount;
  if (rowCount > LIMITS.rowCount && hidden) {
    return { name, index, hidden, cells: [], styles: [], merges: [] };
  }
  if (rowCount > LIMITS.rowCount) throw fileError.tooManyRows(name);

  const merges: CellRange[] = [];
  for (const m of ws['!merges'] ?? []) {
    if (m.s.r === m.e.r && m.s.c === m.e.c) continue;
    merges.push({
      row_start: m.s.r,
      col_start: m.s.c,
      row_end: m.e.r,
      col_end: m.e.c,
    });
  }
  return { name, index, hidden, cells, styles, merges };
}
