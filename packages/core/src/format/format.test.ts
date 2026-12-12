import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EMPTY_TEXT,
  formatDate,
  formatFileSize,
  formatNumber,
  formatPercent,
  formatPeriod,
  formatRupiah,
  formatRupiahShort,
} from './index';

afterEach(() => vi.unstubAllEnvs());

describe('number', () => {
  it('Indonesian thousands and decimals', () => {
    expect(formatNumber(12480)).toBe('12.480');
    expect(formatNumber(94.5, { maxDecimals: 1 })).toBe('94,5');
    expect(formatNumber(94, { maxDecimals: 2 })).toBe('94');
    expect(formatNumber(94, { maxDecimals: 2, minDecimals: 2 })).toBe('94,00');
    expect(formatNumber(1234567.891, { maxDecimals: 2 })).toBe('1.234.567,89');
    expect(formatNumber(-1500)).toBe('-1.500');
    expect(formatNumber(1.005, { maxDecimals: 2 })).toBe('1,01');
  });

  it('default is at most 2 decimals without trailing zeros', () => {
    expect(formatNumber(12.5)).toBe('12,5');
    expect(formatNumber(0.1 + 0.2)).toBe('0,3');
    expect(formatNumber(12480)).toBe('12.480');
    expect(formatNumber(1234567.891)).toBe('1.234.567,89');
    expect(formatNumber(-12.5)).toBe('-12,5');
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(0.004)).toBe('0,004');
    expect(formatNumber(-0.004)).toBe('-0,004');
    expect(formatNumber(0.00042)).toBe('0,0004');
    expect(formatNumber(0.005)).toBe('0,01');
    expect(formatNumber(0.004, { maxDecimals: 0 })).toBe('0');
  });

  it('internal callers do not change', () => {
    expect(formatPercent(0.945)).toBe('94,5%');
    expect(formatPercent(0.5)).toBe('50%');
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe('1,5 MB');
    expect(formatFileSize(10 * 1024 * 1024)).toBe('10 MB');
    expect(formatFileSize(900)).toBe('900 B');
    expect(formatRupiah(1999.6)).toBe('Rp 2.000');
    expect(formatRupiahShort(84_200_000)).toBe('Rp 84,2 jt');
  });

  it('negative zero does not show as -0', () => {
    expect(formatNumber(-0)).toBe('0');
    expect(formatNumber(-0.4, { maxDecimals: 0 })).toBe('0');
    expect(formatNumber(-0.001, { maxDecimals: 1 })).toBe('0');
    expect(formatPercent(-0.00001)).toBe('0%');
    expect(formatRupiah(-0.2)).toBe('Rp 0');
  });

  it('percent from a fraction', () => {
    expect(formatPercent(0.945)).toBe('94,5%');
    expect(formatPercent(0.125)).toBe('12,5%');
    expect(formatPercent(1)).toBe('100%');
    expect(formatPercent(0.0833, 2)).toBe('8,33%');
    expect(formatPercent(-0.05)).toBe('-5%');
  });

  it('empty values', () => {
    for (const f of [
      formatNumber,
      formatPercent,
      formatRupiah,
      formatRupiahShort,
      formatFileSize,
    ]) {
      expect(f(null)).toBe(EMPTY_TEXT);
      expect(f(Number.NaN)).toBe(EMPTY_TEXT);
      expect(f(Number.POSITIVE_INFINITY)).toBe(EMPTY_TEXT);
    }
    expect(EMPTY_TEXT).toBe('Belum ada data');
    expect(formatDate(null)).toBe(EMPTY_TEXT);
    expect(formatPeriod(null, 'month')).toBe(EMPTY_TEXT);
  });
});

describe('rupiah', () => {
  it('full', () => {
    expect(formatRupiah(1500000)).toBe('Rp 1.500.000');
    expect(formatRupiah(0)).toBe('Rp 0');
    expect(formatRupiah(-1500000)).toBe('-Rp 1.500.000');
    expect(formatRupiah(1999.6)).toBe('Rp 2.000');
  });

  it.each([
    [0, 'Rp 0'],
    [950, 'Rp 950'],
    [12500, 'Rp 12,5 rb'],
    [999, 'Rp 999'],
    [1000, 'Rp 1 rb'],
    [84_200_000, 'Rp 84,2 jt'],
    [84_249_999, 'Rp 84,2 jt'],
    [2_480_000_000, 'Rp 2,48 M'],
    [345_600_000, 'Rp 346 jt'],
    [1_200_000_000_000, 'Rp 1,2 T'],
    [5_000_000_000_000_000, 'Rp 5.000 T'],
    [-84_200_000, '-Rp 84,2 jt'],
    [-0, 'Rp 0'],
  ])('short form of %d is %s', (n, result) => {
    expect(formatRupiahShort(n)).toBe(result);
  });

  it('rounding never gives 1.000 of a unit', () => {
    expect(formatRupiahShort(999_950_000)).toBe('Rp 1 M');
    expect(formatRupiahShort(999_950)).toBe('Rp 1 jt');
    expect(formatRupiahShort(999_500)).toBe('Rp 1 jt');
    expect(formatRupiahShort(999_400)).toBe('Rp 999 rb');
    expect(formatRupiahShort(999.6)).toBe('Rp 1 rb');
    expect(formatRupiahShort(999_950_000_000)).toBe('Rp 1 T');
    expect(formatRupiahShort(-999_950_000)).toBe('-Rp 1 M');
  });
});

describe('date and period', () => {
  it('date', () => {
    expect(formatDate('2026-11-22')).toBe('22/11/2026');
    expect(formatDate('2026-01-05')).toBe('05/01/2026');
    expect(formatDate('bukan tanggal')).toBe('bukan tanggal');
  });

  it('period per unit', () => {
    expect(formatPeriod('2026-11-22', 'day')).toBe('22/11/2026');
    expect(formatPeriod('2026-11-22', 'week')).toBe('Mgg 22/11/2026');
    expect(formatPeriod('2026-11-01', 'month')).toBe('Nov 2026');
    expect(formatPeriod('2026-08-15', 'month')).toBe('Agu 2026');
    expect(formatPeriod('2026-05-01', 'month')).toBe('Mei 2026');
    expect(formatPeriod('2026-11-01', 'year')).toBe('2026');
    expect(formatPeriod('2026-11', 'month')).toBe('Nov 2026');
  });
});

describe('file size', () => {
  it('units', () => {
    expect(formatFileSize(10 * 1024 * 1024)).toBe('10 MB');
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe('1,5 MB');
    expect(formatFileSize(512 * 1024)).toBe('512 KB');
    expect(formatFileSize(900)).toBe('900 B');
    expect(formatFileSize(15 * 1024 ** 3)).toBe('15 GB');
  });
});

describe('does not depend on time zone or locale', () => {
  it('same result in three zones', () => {
    const result = ['Asia/Jakarta', 'UTC', 'America/Los_Angeles'].map((z) => {
      vi.stubEnv('TZ', z);
      return [
        formatDate('2026-11-22'),
        formatPeriod('2026-11-01', 'month'),
        formatRupiahShort(84_200_000),
        formatNumber(12480),
      ].join('|');
    });
    expect(new Set(result).size).toBe(1);
  });
});
