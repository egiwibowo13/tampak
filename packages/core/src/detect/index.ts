/** `detectSheet` (RI 7): area, header, data rows, column types and roles, and a confidence score. */
import type { CellValue, ColumnRole, ColumnType } from '../contracts/base';
import type {
  Aggregation,
  CellIssue,
  Column,
  DetectionOverrides,
  DetectionResult,
  DetectionWarning,
  RawSheet,
} from '../contracts/detection';
import { AppError } from '../contracts/errors';
import type { DetectSheet } from '../contracts/interfaces';
import { LIMITS } from '../contracts/limits';
import { convertValue } from '../convert';
import { type Area, columnLetter, findArea, formatArea, parseArea } from './area';
import { type CellKind, cellKind, isBlank, textFormat } from './cells';
import { findHeaderRow, headerName, headerRows, normalize } from './header';

const MAX_ISSUES = 1000;

const TOTAL_WORD = /^(grand |sub ?)?total\b|^sub ?total\b|^jumlah\b/i;
const NOTE_WORD = /^(\*|catatan|ket[.:]|keterangan:|note|dibuat|disetujui|mengetahui|sumber:)/i;
const MONEY_NAME =
  /\b(harga|total|nilai|omzet|biaya|nominal|bayar|pendapatan|pemasukan|pengeluaran|masuk|keluar|saldo|gaji|modal|laba)\b/i;
const CODE_NAME = /\b(kode|id|no|nomor|nik|nis|sku|telp|telepon|hp|pos|rekening)\b/i;
const NOTE_NAME = /\b(ket|keterangan|catatan|note|memo)\b/i;
const AVERAGE_NAME = /\b(harga|persen|usia|umur|rata|skor|suhu)\b/i;
const MONTH_NAME = /^(jan|feb|mar|apr|mei|jun|jul|agu|agt|sep|okt|nov|des)[a-z]*\.?( \d{2,4})?$/i;

type Row = { index: number; cells: CellValue[] };

const emptyTable = () =>
  new AppError('no_table', 'Sheet ini tidak berisi tabel. Isi datanya di Excel, lalu upload lagi.');

/** Removes rows that are not data, and stops where a second table starts below. */
function cleanRows(sheet: RawSheet, area: Area, header: number, names: string[]) {
  const width = area.lastColumn - area.firstColumn + 1;
  const columns = Array.from({ length: width }, (_, i) => area.firstColumn + i);
  const all: Row[] = [];
  for (let r = header + 1; r <= area.lastRow; r++) {
    all.push({ index: r, cells: columns.map((c) => sheet.cells[r]?.[c] ?? null) });
  }
  const filledCount = (row: Row) => row.cells.filter((v) => !isBlank(v)).length;
  const fullEnough = Math.max(1, Math.ceil(width / 2));
  const lastFull = all.findLastIndex((row) => filledCount(row) >= fullEnough);

  const rows: Row[] = [];
  const discarded: DetectionResult['discarded'] = [];
  // Since the last total row, and over the whole table, for subtotals and the grand total.
  const sums: number[] = new Array(width).fill(0);
  const grand: number[] = new Array(width).fill(0);
  let otherTable = false;
  let afterGap = false;

  for (const [i, row] of all.entries()) {
    const drop = (reason: DetectionResult['discarded'][number]['reason']) =>
      discarded.push({ row: row.index + 1, reason });
    const count = filledCount(row);
    if (count === 0) {
      drop('empty');
      afterGap = true;
      continue;
    }
    const texts = row.cells.map((v) => (typeof v === 'string' ? v.trim() : ''));
    const first = row.cells.find((v) => !isBlank(v));
    const firstText = typeof first === 'string' ? first.trim() : '';

    const same = row.cells.filter(
      (v, c) => !isBlank(v) && normalize(v) === normalize(names[c] ?? ''),
    );
    if (same.length === count && count >= Math.min(2, width)) {
      drop('repeated_header');
      continue;
    }

    // After a gap, a full row of labels with typed data below is the header of another table.
    const next = all[i + 1];
    if (
      afterGap &&
      rows.length > 0 &&
      count >= 2 &&
      texts.filter((t) => t && cellKind(t, null) === 'text').length === count &&
      next?.cells.some((v) => typeof v === 'number') &&
      row.cells.some(
        (v, c) =>
          !isBlank(v) &&
          typeof next.cells[c] === 'number' &&
          rows.some((d) => isBlank(d.cells[c]) || typeof d.cells[c] !== 'string'),
      )
    ) {
      const types = row.cells.some(
        (v, c) =>
          !isBlank(v) && rows.every((d) => typeof d.cells[c] === 'number' || isBlank(d.cells[c])),
      );
      if (types) {
        otherTable = true;
        break;
      }
    }
    afterGap = false;

    // "Total Care Shampoo" is a product: a total row also has empty cells or repeats the sum.
    if (TOTAL_WORD.test(firstText)) {
      const repeats = (v: CellValue, sum: number | undefined) =>
        typeof v === 'number' && v !== 0 && Math.abs(v - (sum ?? 0)) < 0.5;
      const repeatsSum =
        rows.length > 1 && row.cells.some((v, c) => repeats(v, sums[c]) || repeats(v, grand[c]));
      if (count <= width / 2 || repeatsSum) {
        drop('total');
        sums.fill(0);
        continue;
      }
    }

    const sparse = width >= 3 && count < fullEnough;
    const textOnly = row.cells.every((v) => isBlank(v) || typeof v === 'string');
    if (
      sparse &&
      textOnly &&
      (i > lastFull || NOTE_WORD.test(firstText) || (count === 1 && firstText.length > 40))
    ) {
      drop('note');
      continue;
    }

    rows.push(row);
    for (const [c, v] of row.cells.entries()) {
      if (typeof v !== 'number') continue;
      sums[c] = (sums[c] ?? 0) + v;
      grand[c] = (grand[c] ?? 0) + v;
    }
  }
  return { rows, discarded, otherTable };
}

function chooseType(kinds: Map<CellKind, number>, name: string): ColumnType {
  const count = (k: CellKind) => kinds.get(k) ?? 0;
  const total = [...kinds.values()].reduce((a, b) => a + b, 0);
  if (total === 0 || count('code') > total * 0.2) return 'text';
  if (count('date') >= total * 0.8) return 'date';
  const numeric = count('number') + count('rupiah') + count('percent');
  if (numeric < total * 0.8) return 'text';
  if (count('percent') > numeric / 2) return 'percent';
  // Numbers that name something must never be added up.
  if (CODE_NAME.test(name)) return 'text';
  if (count('rupiah') >= numeric / 2 || MONEY_NAME.test(name)) return 'rupiah';
  return 'number';
}

function chooseRole(type: ColumnType, name: string, values: CellValue[]): ColumnRole {
  const filled = values.filter((v) => !isBlank(v));
  if (filled.length < values.length * 0.1) return 'ignore';
  if (type === 'date') return 'time';
  if (type !== 'text') return 'value';
  if (CODE_NAME.test(name)) return 'key';
  if (NOTE_NAME.test(name) && new Set(filled.map(String)).size > filled.length / 2) return 'ignore';
  return 'category';
}

const aggregationFor = (type: ColumnType, name: string): Aggregation =>
  type === 'percent' || AVERAGE_NAME.test(name) ? 'avg' : 'sum';

export const detectSheet: DetectSheet = (sheet: RawSheet, overrides: DetectionOverrides = {}) => {
  const found = findArea(sheet);
  if (!found) throw emptyTable();
  const chosen = overrides.area ? parseArea(overrides.area) : null;
  const area = chosen ?? { ...found.area };
  const warnings: DetectionWarning[] = [];

  let header: number;
  let weak = false;
  if (overrides.headerRow !== undefined) {
    header = overrides.headerRow - 1;
    if (header < area.firstRow || header > area.lastRow) throw emptyTable();
  } else if (chosen) {
    header = findHeaderRow(sheet, area).row;
  } else {
    ({ row: header, weak } = findHeaderRow(sheet, area));
  }
  const rowsOfHeader = headerRows(sheet, area, header);
  const width = area.lastColumn - area.firstColumn + 1;
  const names = Array.from({ length: width }, (_, i) =>
    headerName(sheet, rowsOfHeader, area.firstColumn + i),
  );

  const { rows: cleaned, discarded, otherTable } = cleanRows(sheet, area, header, names);
  const rows = cleaned.slice(0, LIMITS.rowCount);
  if (cleaned.length > rows.length) warnings.push({ code: 'row_limit_exceeded' });
  if (otherTable || (!chosen && found.otherTable)) warnings.push({ code: 'other_table' });
  if (weak) warnings.push({ code: 'weak_header' });

  // Columns with neither a name nor data are spacing, not columns.
  const used = names.flatMap((name, i) =>
    name || rows.some((r) => !isBlank(r.cells[i])) ? [i] : [],
  );
  if (used.length === 0) throw emptyTable();

  const issues: CellIssue[] = [];
  const seenNames = new Map<string, number>();
  let ambiguousDate = false;
  let badCells = 0;

  const columns: Column[] = used.map((i, position) => {
    const source = area.firstColumn + i;
    const letter = columnLetter(source);
    const original = names[i] ?? '';
    let display = (original || `Kolom ${letter}`).slice(0, 190);
    const key = display.toLowerCase();
    const times = (seenNames.get(key) ?? 0) + 1;
    seenNames.set(key, times);
    if (times > 1) display = `${display} ${times}`;
    if (!original) warnings.push({ code: 'empty_header', column: `c_${position + 1}` });
    if (times > 1) warnings.push({ code: 'duplicate_header', column: `c_${position + 1}` });

    const id = `c_${position + 1}`;
    const values = rows.map((r) => r.cells[i] ?? null);
    const kinds = new Map<CellKind, number>();
    for (const [n, value] of values.entries()) {
      const kind = cellKind(value, sheet.styles[rows[n]?.index ?? 0]?.[source] ?? null);
      if (kind !== 'empty') kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    }
    const type = chooseType(kinds, original);
    const { format, ambiguousDate: unclear } = textFormat(values);
    if (type === 'date' && unclear) {
      ambiguousDate = true;
      warnings.push({ code: 'ambiguous_date', column: id });
    }

    let filled = 0;
    let bad = 0;
    for (const [n, value] of values.entries()) {
      if (isBlank(value)) continue;
      filled++;
      if (type === 'text' || convertValue(value, type, format) !== null) continue;
      bad++;
      if (issues.length < MAX_ISSUES)
        issues.push({ column: id, row: (rows[n]?.index ?? 0) + 1, value: String(value) });
    }
    if (bad > 0) {
      badCells += bad;
      warnings.push({ code: 'bad_cells', column: id, count: bad });
    }

    const role = chooseRole(type, original, values);
    const share = type === 'text' ? 1 : (filled - bad) / Math.max(1, filled);
    return {
      id,
      source_column: letter,
      original_name: original,
      display_name: display,
      type,
      role,
      ...(role === 'value' ? { aggregation: aggregationFor(type, original) } : {}),
      text_format: format,
      position,
      confidence: Math.round(filled === 0 ? 50 : share * 100),
    };
  });

  if (names.filter((n) => MONTH_NAME.test(n)).length >= 3) warnings.push({ code: 'months_across' });

  const average = columns.reduce((sum, c) => sum + c.confidence, 0) / columns.length;
  const penalty =
    (weak ? 25 : 0) +
    (ambiguousDate ? 10 : 0) +
    (warnings.some((w) => w.code === 'other_table') ? 10 : 0) +
    (warnings.some((w) => w.code === 'months_across') ? 20 : 0) +
    (badCells > 0 ? 5 : 0) +
    (rows.length === 0 ? 40 : 0);

  const lastRow = rows.at(-1)?.index ?? header;
  return {
    sheet_name: sheet.name,
    sheet_index: sheet.index,
    area: formatArea({
      firstRow: rowsOfHeader[0] ?? header,
      lastRow: chosen ? area.lastRow : lastRow,
      firstColumn: area.firstColumn + (used[0] ?? 0),
      lastColumn: area.firstColumn + (used.at(-1) ?? 0),
    }),
    header_row: header + 1,
    header_row_count: rowsOfHeader.length,
    columns,
    rows: rows.map((r) => used.map((i) => r.cells[i] ?? null)),
    row_numbers: rows.map((r) => r.index + 1),
    discarded,
    issues,
    warnings,
    confidence: Math.max(0, Math.min(100, Math.round(average - penalty))),
  };
};
