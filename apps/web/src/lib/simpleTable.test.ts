import type { CellStyle, CellValue, RawSheet } from '@tampak/core';
import { describe, expect, it } from 'vitest';
import { simpleTable } from './simpleTable';

const sheet = (cells: CellValue[][], styles: (CellStyle | null)[][] = []): RawSheet => ({
  name: 'Nov',
  index: 0,
  hidden: false,
  cells,
  styles,
  merges: [],
});

describe('simpleTable', () => {
  it('skips a title above the header and keeps Excel row numbers', () => {
    const table = simpleTable(
      sheet(
        [
          ['Laporan toko'],
          [],
          [null, 'Tanggal', 'Barang', 'Total'],
          [null, '2026-11-01', 'Kopi', 5000],
          [],
          [null, '2026-11-02', 'Teh', 3000],
        ],
        [
          [],
          [],
          [],
          [null, 'date', 'general', 'currency'],
          [],
          [null, 'date', 'general', 'currency'],
        ],
      ),
    );
    expect(table).toMatchObject({ area: 'B3:D6', header_row: 3, row_numbers: [4, 6] });
    expect(table?.columns.map((c) => [c.display_name, c.type, c.source_column])).toEqual([
      ['Tanggal', 'date', 'B'],
      ['Barang', 'text', 'C'],
      ['Total', 'rupiah', 'D'],
    ]);
  });

  it('keeps mixed and text numbers as text, and names an unnamed column', () => {
    const table = simpleTable(
      sheet([
        ['Kode', 'Jumlah', null],
        ['0012', 5, 'x'],
        ['0013', 'lima', 'y'],
      ]),
    );
    expect(table?.columns.map((c) => c.type)).toEqual(['text', 'text', 'text']);
    expect(table?.columns[2]?.display_name).toBe('Kolom C');
  });

  it('handles 200.000 rows and never drops columns', () => {
    const many = [['A'], ...Array.from({ length: 200_000 }, () => [1])];
    expect(simpleTable(sheet(many))?.rows).toHaveLength(200_000);
    const wide = Array.from({ length: 1200 }, (_, i) => `k${i}`);
    expect(simpleTable(sheet([wide, wide]))?.columns).toHaveLength(1200);
  });

  it('gives nothing for an empty sheet', () => {
    expect(simpleTable(sheet([[], [null, ' ']]))).toBeNull();
  });
});
