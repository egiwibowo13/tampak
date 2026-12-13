import type { Column, ColumnType } from '@tampak/core';
import { describe, expect, it } from 'vitest';
import { toEditData } from '../src/input';

const column = (id: string, type: ColumnType): Column => ({
  id,
  source_column: 'A',
  original_name: 'x',
  display_name: `Kolom ${type}`,
  type,
  role: 'value',
  // How the Excel file was written does not change how typed input is read.
  text_format: { decimal: '.', date_order: 'month_first' },
  position: 0,
  confidence: 100,
});
const columns = [
  column('c_n', 'number'),
  column('c_r', 'rupiah'),
  column('c_p', 'percent'),
  column('c_d', 'date'),
  column('c_t', 'text'),
];

describe('toEditData', () => {
  it('reads input the way values are shown', () => {
    expect(
      toEditData(columns, {
        c_n: '1.500,5',
        c_r: 'Rp 1.500',
        c_p: '12,5',
        c_d: '2/1/2026',
        c_t: ' a "b" ',
      }),
    ).toEqual({ c_n: 1500.5, c_r: 1500, c_p: 0.125, c_d: '2026-01-02', c_t: ' a "b" ' });
  });

  it('accepts a percent sign, an ISO date, numbers, and zero', () => {
    expect(toEditData(columns, { c_p: '12,5%', c_d: '2026-11-22', c_n: 0, c_r: '0' })).toEqual({
      c_p: 0.125,
      c_d: '2026-11-22',
      c_n: 0,
      c_r: 0,
    });
  });

  it('clears a cell with empty input', () => {
    expect(toEditData(columns, { c_n: '  ', c_t: '', c_d: null })).toEqual({
      c_n: null,
      c_t: null,
      c_d: null,
    });
    expect(toEditData(columns, {})).toEqual({});
  });

  it('refuses values it cannot read, and unknown columns', () => {
    const unreadable: Record<string, string>[] = [
      { c_n: '1.5' },
      { c_r: 'abc' },
      { c_d: '31/02/2026' },
      { c_p: 'x' },
      { c_zz: '1' },
    ];
    for (const input of unreadable)
      expect(() => toEditData(columns, input)).toThrow(
        expect.objectContaining({ code: 'invalid_request' }),
      );
    expect(() => toEditData(columns, { c_n: 'abc' })).toThrow(
      'Isi Kolom number dengan angka, contohnya 1.500.',
    );
  });
});
