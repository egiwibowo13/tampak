import { type CellStyle, type CellValue, LIMITS, parseCsv, type RawSheet } from '@tampak/core';
import { fileError } from './errors';

/** Every CSV cell stays raw text. Reading numbers and dates is the job of detection. */
export function csvToSheet(text: string, name: string): RawSheet {
  const { rows } = parseCsv(text);
  const cells: CellValue[][] = [];
  const styles: (CellStyle | null)[][] = [];
  let last = 0;

  for (let r = 0; r < rows.length; r++) {
    const source = rows[r] as string[];
    const values: CellValue[] = [];
    const rowStyles: (CellStyle | null)[] = [];
    let end = -1;
    for (let c = 0; c < source.length; c++) {
      const v = source[c] as string;
      const content = v.trim() === '' ? null : v;
      values.push(content);
      rowStyles.push(content === null ? null : 'general');
      if (content !== null) end = c;
    }
    values.length = end + 1;
    rowStyles.length = end + 1;
    if (end >= 0) last = r + 1;
    cells.push(values);
    styles.push(rowStyles);
  }
  cells.length = last;
  styles.length = last;
  if (last > LIMITS.rowCount) throw fileError.tooManyRows(name);
  return { name, index: 0, hidden: false, cells, styles, merges: [] };
}
