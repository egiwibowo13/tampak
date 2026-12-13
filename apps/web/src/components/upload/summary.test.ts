import type { RawSheet } from '@tampak/core';
import { describe, expect, it } from 'vitest';
import { summarizeSheets } from './summary';

const sheet = (name: string, cells: RawSheet['cells'], hidden = false): RawSheet => ({
  name,
  index: 0,
  hidden,
  cells,
  styles: cells.map((row) => row.map(() => null)),
  merges: [],
});

const sales = [
  ['Produk', 'Qty'],
  ['Kopi', 2],
  ['Teh', 3],
];

describe('summarizeSheets', () => {
  it('counts rows and columns, leaving out hidden and empty sheets', () => {
    const summary = summarizeSheets([
      sheet('Penjualan', sales),
      sheet('Kosong', []),
      sheet('Rahasia', sales, true),
    ]);
    expect(summary.sheets).toEqual([{ name: 'Penjualan', rows: 2, columns: 2 }]);
    expect(summary.skipped).toEqual(['Kosong']);
  });

  it('refuses a file without any data', () => {
    expect(() => summarizeSheets([sheet('Kosong', [])])).toThrow('File ini tidak berisi data.');
  });
});
