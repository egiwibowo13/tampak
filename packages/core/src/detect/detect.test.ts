import { describe, expect, it } from 'vitest';
import type { CellValue } from '../contracts/base';
import type { CellRange, RawSheet } from '../contracts/detection';
import { detectSheet } from '.';

const sheet = (cells: CellValue[][], merges: CellRange[] = []): RawSheet => ({
  name: 'S',
  index: 0,
  hidden: false,
  cells,
  styles: [],
  merges,
});

describe('detectSheet', () => {
  it('joins a stacked header', () => {
    const r = detectSheet(
      sheet(
        [
          ['Produk', 'Penjualan', null, 'Stok'],
          [null, 'Qty', 'Total', null],
          ['Kopi', 2, 'Rp 10.000', 5],
          ['Teh', 1, 'Rp 4.000', 7],
        ],
        [{ row_start: 0, row_end: 0, col_start: 1, col_end: 2 }],
      ),
    );
    expect(r.header_row).toBe(2);
    expect(r.header_row_count).toBe(2);
    expect(r.columns.map((c) => c.display_name)).toEqual([
      'Produk',
      'Penjualan Qty',
      'Penjualan Total',
      'Stok',
    ]);
    expect(r.columns[2]?.type).toBe('rupiah');
    expect(r.rows).toHaveLength(2);
  });

  it('takes the bigger of two tables side by side and says so', () => {
    const cells = [
      ['Nama', 'Nilai', 'Kelas', null, 'Kode', 'Stok'],
      ...[1, 2, 3, 4, 5].map((n) => [`S${n}`, n * 10, 'A', null, `K${n}`, n]),
    ];
    const r = detectSheet(sheet(cells));
    expect(r.area).toBe('A1:C6');
    expect(r.warnings).toContainEqual({ code: 'other_table' });
  });

  it('stops at a second table below', () => {
    const r = detectSheet(
      sheet([
        ['Barang', 'Jumlah'],
        ['Kopi', 3],
        ['Teh', 4],
        [],
        ['Supplier', 'Kota'],
        ['PT Maju', 7],
      ]),
    );
    expect(r.rows).toHaveLength(2);
    expect(r.warnings).toContainEqual({ code: 'other_table' });
  });

  it('keeps text only data rows after an empty row', () => {
    const r = detectSheet(sheet([['Nama', 'Kota'], ['Ani', 'Solo'], [], ['Budi', 'Tegal']]));
    expect(r.rows).toHaveLength(2);
  });

  it('reads English numbers and month first dates per column', () => {
    const r = detectSheet(
      sheet([
        ['Date', 'Amount'],
        ['11/22/2026', '1,234.50'],
        ['11/02/2026', '99.00'],
      ]),
    );
    expect(r.columns.map((c) => [c.type, c.text_format])).toEqual([
      ['date', { decimal: ',', date_order: 'month_first' }],
      ['number', { decimal: '.', date_order: 'day_first' }],
    ]);
  });

  it('keeps codes as text, warns about bad cells and ambiguous dates', () => {
    const r = detectSheet(
      sheet([
        ['No', 'Tanggal', 'HP', 'Total'],
        [1, '01/02/2026', '08123456789', 1000],
        [2, '03/04/2026', '08129999999', 2000],
        [3, '05/06/2026', '08121111111', 3000],
        [4, '07/08/2026', '08122222222', 4000],
        [5, '09/10/2026', '08123333333', 'gratis'],
      ]),
    );
    expect(r.columns.map((c) => `${c.type}:${c.role}`)).toEqual([
      'text:key',
      'date:time',
      'text:key',
      'rupiah:value',
    ]);
    expect(r.issues).toEqual([{ column: 'c_4', row: 6, value: 'gratis' }]);
    expect(r.warnings.map((w) => w.code)).toEqual(['ambiguous_date', 'bad_cells']);
    expect(r.confidence).toBeLessThan(90);
  });

  it('follows the header row and area chosen by the user', () => {
    const data = sheet([['Judul'], ['a', 'b'], ['c', 'd'], ['e', 'f']]);
    expect(detectSheet(data, { headerRow: 3 }).rows).toEqual([['e', 'f']]);
    expect(detectSheet(data, { area: 'A2:A4' }).columns).toHaveLength(1);
  });

  it('numbers repeated names, names empty ones, and flags months across', () => {
    const r = detectSheet(
      sheet([
        ['Jan', 'Feb', 'Mar', 'Feb', null],
        [1, 2, 3, 4, 5],
      ]),
      { headerRow: 1 },
    );
    expect(r.columns.map((c) => c.display_name)).toEqual(['Jan', 'Feb', 'Mar', 'Feb 2', 'Kolom E']);
    expect(r.warnings.map((w) => w.code)).toEqual(
      expect.arrayContaining(['duplicate_header', 'empty_header', 'months_across']),
    );
  });

  it('refuses an empty sheet', () => {
    expect(() => detectSheet(sheet([[], [null, ' ']]))).toThrow(/tidak berisi tabel/);
  });
});
