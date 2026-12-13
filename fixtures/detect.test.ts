import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { detectionResultSchema, detectSheet, type RawSheet } from '../packages/core/src';
import { readBytes } from '../packages/excel/src';

const read = (name: string): RawSheet[] =>
  readBytes(new Uint8Array(readFileSync(new URL(name, import.meta.url))));

const detect = (name: string, sheet = 0) => {
  const result = detectSheet(read(name)[sheet] as RawSheet);
  detectionResultSchema.parse(result);
  return result;
};

const summary = (r: ReturnType<typeof detect>) =>
  r.columns.map((c) => `${c.display_name}:${c.type}:${c.role}`);

describe('detectSheet on the fixtures', () => {
  it.each([
    'clean-sales.xlsx',
    'csv-semicolon.csv',
    'report-title-subtotal.xlsx',
    'workbook-many-sheets.xlsx',
    'xls-legacy-cash.xls',
  ])('%s', (name) => {
    const all = read(name)
      .filter((s) => !s.hidden)
      .map((s) => {
        const r = detectSheet(s);
        detectionResultSchema.parse(r);
        return {
          sheet: r.sheet_name,
          area: r.area,
          header_row: r.header_row,
          rows: r.rows.length,
          columns: summary(r),
          discarded: r.discarded.filter((d) => d.reason !== 'empty'),
          warnings: r.warnings,
          confidence: r.confidence,
        };
      });
    expect(all).toMatchSnapshot();
  });

  it('keeps "Total Care Shampoo" and drops subtotals, the grand total, and the note', () => {
    const r = detect('report-title-subtotal.xlsx');
    expect(r.header_row).toBe(5);
    const products = r.rows.map((row) => String(row[0]));
    expect(products).toContain('Total Care Shampoo');
    expect(products.filter((p) => /^(Total Minggu|Grand|Jumlah)/i.test(p))).toEqual([]);
  });
});
