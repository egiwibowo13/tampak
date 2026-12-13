import { describe, expect, it } from 'vitest';
import type { CellValue, ColumnType } from './contracts/base';
import { convertValue } from './convert';

const ID = { decimal: ',', date_order: 'day_first' } as const;
const US = { decimal: '.', date_order: 'month_first' } as const;

describe('convertValue', () => {
  it.each<[CellValue, ColumnType, CellValue]>([
    ['Rp 1.500.000', 'rupiah', 1_500_000],
    ['-Rp 2.000', 'rupiah', -2000],
    ['(1.250,50)', 'number', -1250.5],
    ['Rp 5.000,-', 'rupiah', 5000],
    ['1.5', 'number', null],
    ['abc', 'number', null],
    [42, 'number', 42],
    ['12,5%', 'percent', 0.125],
    [0.125, 'percent', 0.125],
    ['22/11/2026', 'date', '2026-11-22'],
    ['2026-11-22', 'date', '2026-11-22'],
    ['31/02/2026', 'date', null],
    ['1-2-26', 'date', '2026-02-01'],
    [45000, 'date', null],
    ['22 Nov 2026', 'date', '2026-11-22'],
    ['5-Agt-26', 'date', '2026-08-05'],
    ['November 2026', 'date', '2026-11-01'],
    ['Nov 26', 'date', null],
    ['Toko 2026', 'date', null],
    ['  ', 'text', null],
    [0, 'text', '0'],
    [null, 'number', null],
  ])('reads %o as %s: %o', (value, type, expected) => {
    expect(convertValue(value, type, ID)).toBe(expected);
  });

  it('follows the text format of the column', () => {
    expect(convertValue('1,500.25', 'number', US)).toBe(1500.25);
    expect(convertValue('11/22/2026', 'date', US)).toBe('2026-11-22');
  });
});
