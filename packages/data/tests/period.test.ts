import { describe, expect, it } from 'vitest';
import { comparedPeriod, fillPeriods, lastMonth } from '../src/period';

describe('periods', () => {
  it('takes the month of the newest date, up to that date', () => {
    expect(lastMonth('2026-11-13')).toEqual({ from: '2026-11-01', to: '2026-11-13' });
  });

  it.each([
    ['2026-11-01', '2026-11-30', '2026-10-01', '2026-10-31'],
    ['2026-11-01', '2026-11-13', '2026-10-01', '2026-10-13'],
    ['2026-03-01', '2026-03-31', '2026-02-01', '2026-02-28'],
    ['2026-03-01', '2026-03-30', '2026-02-01', '2026-02-28'],
    ['2026-01-01', '2026-03-31', '2025-10-01', '2025-12-31'],
    ['2026-11-10', '2026-11-16', '2026-11-03', '2026-11-09'],
  ])('compares %s to %s with %s to %s', (from, to, f, t) => {
    expect(comparedPeriod({ from, to }, 'previous_period')).toEqual({ from: f, to: t });
  });

  it('compares with the same period a year before, also around 29 February', () => {
    expect(comparedPeriod({ from: '2028-02-01', to: '2028-02-29' }, 'previous_year')).toEqual({
      from: '2027-02-01',
      to: '2027-02-28',
    });
  });

  it('fills gaps and gives up on absurd ranges', () => {
    expect(fillPeriods('2026-11-30', '2027-01-04', 'week', 10)).toHaveLength(6);
    expect(fillPeriods('2026-01-01', '2026-03-01', 'month', 10)).toEqual([
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
    ]);
    expect(fillPeriods('1900-01-01', '2026-01-01', 'day', 2000)).toBeNull();
  });
});
