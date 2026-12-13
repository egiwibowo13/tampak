/**
 * Stand in until `detectSheet` (task 2.1): the header is the first well filled row, everything below
 * it is data, and types come only from cells that are already typed. Text is never reinterpreted.
 */
import type {
  CellStyle,
  CellValue,
  Column,
  ColumnType,
  DetectionResult,
  RawSheet,
} from '@tampak/core';

const HEADER_SEARCH_ROWS = 20;

const isFilled = (v: CellValue | undefined) =>
  v !== null && v !== undefined && String(v).trim() !== '';

/** 0 is `A`, 26 is `AA`. */
function columnLetter(index: number): string {
  let n = index + 1;
  let letters = '';
  while (n > 0) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

function guessType(values: CellValue[], styles: (CellStyle | null)[]): ColumnType {
  const filled = values.flatMap((v, i) => (isFilled(v) ? [{ v, style: styles[i] }] : []));
  if (filled.length === 0) return 'text';
  if (filled.every((c) => c.style === 'date')) return 'date';
  if (!filled.every((c) => typeof c.v === 'number')) return 'text';
  if (filled.every((c) => c.style === 'currency')) return 'rupiah';
  if (filled.every((c) => c.style === 'percent')) return 'percent';
  return 'number';
}

/** `null` when the sheet has nothing to show. */
export function simpleTable(sheet: RawSheet): DetectionResult | null {
  const counts = sheet.cells.slice(0, HEADER_SEARCH_ROWS).map((r) => r.filter(isFilled).length);
  const widest = Math.max(0, ...counts);
  if (widest === 0) return null;
  const header = counts.findIndex((n) => n >= widest * 0.6);

  const dataRows = sheet.cells
    .map((cells, index) => ({ cells, index }))
    .slice(header + 1)
    .filter(({ cells }) => cells.some(isFilled));
  // A loop, not `Math.max(...rows)`: 100.000 arguments overflow the stack in some browsers.
  let width = 0;
  for (const cells of [sheet.cells[header] ?? [], ...dataRows.map((r) => r.cells)])
    width = Math.max(width, cells.findLastIndex(isFilled) + 1);
  // Too many columns are refused when saving, never dropped silently.
  const used = Array.from({ length: width }, (_, i) => i).filter(
    (i) => isFilled(sheet.cells[header]?.[i]) || dataRows.some((r) => isFilled(r.cells[i])),
  );
  const first = used[0];
  const last = used.at(-1);
  if (first === undefined || last === undefined) return null;

  const columns: Column[] = used.map((source, position) => {
    const letter = columnLetter(source);
    const name = String(sheet.cells[header]?.[source] ?? '').trim();
    const type = guessType(
      dataRows.map((r) => r.cells[source] ?? null),
      dataRows.map((r) => sheet.styles[r.index]?.[source] ?? null),
    );
    return {
      id: `c_${position + 1}`,
      source_column: letter,
      original_name: name,
      display_name: (name || `Kolom ${letter}`).slice(0, 200),
      type,
      role: type === 'date' ? 'time' : type === 'text' ? 'category' : 'value',
      text_format: { decimal: ',', date_order: 'day_first' },
      position,
      confidence: 0,
    };
  });

  const lastRow = (dataRows.at(-1)?.index ?? header) + 1;
  return {
    sheet_name: sheet.name,
    sheet_index: sheet.index,
    area: `${columnLetter(first)}${header + 1}:${columnLetter(last)}${lastRow}`,
    header_row: header + 1,
    header_row_count: 1,
    columns,
    rows: dataRows.map((r) => used.map((i) => r.cells[i] ?? null)),
    row_numbers: dataRows.map((r) => r.index + 1),
    discarded: [],
    issues: [],
    warnings: [],
    confidence: 0,
  };
}
