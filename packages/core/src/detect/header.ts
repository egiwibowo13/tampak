/** Finding the header row, stacked headers, and the names of the columns. */
import type { CellValue } from '../contracts/base';
import type { RawSheet } from '../contracts/detection';
import type { Area } from './area';
import { cellKind, isBlank } from './cells';

const SEARCH_ROWS = 30;
const LOOK_BELOW = 10;

const columnsOf = (area: Area) =>
  Array.from({ length: area.lastColumn - area.firstColumn + 1 }, (_, i) => area.firstColumn + i);

const at = (sheet: RawSheet, r: number, c: number): CellValue => sheet.cells[r]?.[c] ?? null;

export const normalize = (v: CellValue) =>
  String(v ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

/** The text in a header position: a cell merged down from above counts as filled. */
function labelAt(sheet: RawSheet, r: number, c: number): CellValue {
  const own = at(sheet, r, c);
  if (!isBlank(own)) return own;
  const merge = sheet.merges.find(
    (m) => m.row_start < r && r <= m.row_end && c >= m.col_start && c <= m.col_end,
  );
  return merge ? at(sheet, merge.row_start, merge.col_start) : null;
}

/** How much a row looks like a header: well filled, short unique text, consistent data below. */
function score(sheet: RawSheet, area: Area, row: number): number {
  const columns = columnsOf(area);
  // A row with no cell of its own is not a header, whatever is merged over it.
  if (columns.every((c) => isBlank(at(sheet, row, c)))) return -1;
  const filled = columns.filter((c) => !isBlank(labelAt(sheet, row, c)));
  const labels = filled.filter((c) => {
    const value = labelAt(sheet, row, c);
    return cellKind(value, sheet.styles[row]?.[c] ?? null) === 'text' && String(value).length <= 40;
  });
  const unique = new Set(filled.map((c) => normalize(labelAt(sheet, row, c)))).size;

  let consistency = 0;
  let typed = 0;
  for (const c of filled) {
    const kinds = new Map<string, number>();
    let total = 0;
    let seen = false;
    for (let r = row + 1; r <= Math.min(row + LOOK_BELOW, area.lastRow); r++) {
      // An empty row ends the block, so a table further down does not change this one's score.
      const empty = columns.every((column) => isBlank(at(sheet, r, column)));
      if (empty && seen) break;
      seen ||= !empty;
      const kind = cellKind(at(sheet, r, c), sheet.styles[r]?.[c] ?? null);
      if (kind === 'empty') continue;
      kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
      total++;
    }
    const [kind, most] = [...kinds].sort((a, b) => b[1] - a[1])[0] ?? ['empty', 0];
    if (total > 0) consistency += most / total;
    if (kind !== 'text' && kind !== 'empty') typed++;
  }

  return (
    (filled.length / columns.length) * 4 +
    (labels.length / filled.length) * 3 +
    unique / filled.length +
    (consistency / filled.length) * 2 +
    typed / filled.length
  );
}

export function findHeaderRow(sheet: RawSheet, area: Area): { row: number; weak: boolean } {
  let best = area.firstRow;
  let bestScore = -1;
  const last = Math.min(area.firstRow + SEARCH_ROWS, area.lastRow);
  for (let r = area.firstRow; r <= last; r++) {
    // Earlier rows win a near tie, as in a table that holds only text.
    const value = score(sheet, area, r) - (r - area.firstRow) * 0.02;
    if (value > bestScore) {
      best = r;
      bestScore = value;
    }
  }
  // The names that describe the data are on the row below a group row.
  while (best < area.lastRow - 1 && groupsColumns(sheet, area, best)) best++;
  const columns = columnsOf(area);
  const filled = columns.filter((c) => !isBlank(labelAt(sheet, best, c)));
  const texts = filled.filter(
    (c) => cellKind(labelAt(sheet, best, c), sheet.styles[best]?.[c] ?? null) === 'text',
  );
  return {
    row: best,
    // Under a group header the other names sit higher, in vertically merged cells.
    weak:
      (filled.length < columns.length / 2 && !groupsColumns(sheet, area, best - 1)) ||
      texts.length < filled.length * 0.6,
  };
}

/** A row with a merged cell over some of the columns, the upper part of a stacked header. */
const groupsColumns = (sheet: RawSheet, area: Area, row: number) =>
  sheet.merges.some(
    (m) =>
      m.row_start === row &&
      m.col_end > m.col_start &&
      m.col_end - m.col_start < area.lastColumn - area.firstColumn &&
      !isBlank(at(sheet, row, m.col_start)),
  );

/** Rows above the header that group columns with a merged cell. At most three rows in total. */
export function headerRows(sheet: RawSheet, area: Area, row: number): number[] {
  const rows = [row];
  for (let r = row - 1; r >= area.firstRow && rows.length < 3; r--) {
    if (!groupsColumns(sheet, area, r)) break;
    rows.unshift(r);
  }
  return rows;
}

/** One name per column: the merged group name followed by the name below it. */
export function headerName(sheet: RawSheet, rows: number[], column: number): string {
  const parts: string[] = [];
  for (const r of rows) {
    const merge = sheet.merges.find(
      (m) => r >= m.row_start && r <= m.row_end && column >= m.col_start && column <= m.col_end,
    );
    const value = merge ? at(sheet, merge.row_start, merge.col_start) : at(sheet, r, column);
    const text = String(value ?? '')
      .replace(/\s+/g, ' ')
      .trim();
    if (text && text !== parts.at(-1)) parts.push(text);
  }
  return parts.join(' ');
}
