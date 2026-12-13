import { describe, expect, it } from 'vitest';
import { categoryName, editText, monthRange, periodName, trendOf } from './present';

describe('present', () => {
  it.each([
    ['2026-11-01', '2026-11-30', 'November 2026'],
    ['2026-11-01', '2026-11-13', '1 sampai 13 November 2026'],
    ['2026-10-15', '2026-11-13', '15/10/2026 sampai 13/11/2026'],
  ])('names %s to %s', (from, to, name) => {
    expect(periodName({ from, to })).toBe(name);
  });

  it('covers a whole month', () => {
    expect(monthRange('2028-02-01')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(monthRange('2026-12-01')).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('says in words how a number changed', () => {
    const base = { shape: 'number', value: 1, period: { from: '2026-11-01', to: '2026-11-30' } };
    const trend = (change: number | null) =>
      trendOf({ ...base, comparison: { value: 1, change } } as never, 'previous_period')?.text;
    expect(trend(0.12)).toBe('Naik 12% dari Oktober 2026');
    expect(trend(-0.5)).toBe('Turun 50% dari Oktober 2026');
    expect(trend(null)).toBe('Belum ada data Oktober 2026 untuk dibandingkan');
  });

  it('writes a stored value the way it is typed', () => {
    expect(editText(null, 'text')).toBe('');
    expect(editText(1500000.125, 'rupiah')).toBe('1500000,125');
    expect(editText(0.07, 'percent')).toBe('7');
    expect(editText(0.125, 'percent')).toBe('12,5');
    expect(editText('2026-11-22', 'date')).toBe('22/11/2026');
  });

  it('labels time and empty categories', () => {
    expect(categoryName('2026-11-01', 'month')).toBe('Nov 2026');
    expect(categoryName('2026-11-22', 'day')).toBe('22/11');
    expect(categoryName(null, null)).toBe('Kosong');
  });
});
