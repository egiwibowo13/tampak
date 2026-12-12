import { afterEach, describe, expect, it, vi } from 'vitest';
import { serialToDate, serialToTime } from './date';

const ZONES = ['Asia/Jakarta', 'UTC', 'America/Los_Angeles'];

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('serialToDate', () => {
  it('1900 system', () => {
    expect(serialToDate(1)).toBe('1900-01-01');
    expect(serialToDate(59)).toBe('1900-02-28');
    expect(serialToDate(61)).toBe('1900-03-01');
    expect(serialToDate(25569)).toBe('1970-01-01');
    expect(serialToDate(45000)).toBe('2023-03-15');
    expect(serialToDate(46331)).toBe('2026-11-05');
    expect(serialToDate(2958465)).toBe('9999-12-31');
  });

  it('29 February 1900 bug: serial 60 does not exist in the calendar', () => {
    expect(serialToDate(60)).toBeNull();
    expect(serialToDate(60.5)).toBeNull();
  });

  it('1904 system is 1462 days earlier', () => {
    expect(serialToDate(0, true)).toBe('1904-01-01');
    expect(serialToDate(45000 - 1462, true)).toBe('2023-03-15');
    expect(serialToDate(60, true)).toBe('1904-03-01');
  });

  it('out of range or not a number gives null', () => {
    expect(serialToDate(0)).toBeNull();
    expect(serialToDate(-5)).toBeNull();
    expect(serialToDate(-1, true)).toBeNull();
    expect(serialToDate(2958466)).toBeNull();
    expect(serialToDate(Number.NaN)).toBeNull();
    expect(serialToDate(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('the time part is dropped and does not round up to the next day', () => {
    expect(serialToDate(46331.99)).toBe('2026-11-05');
    expect(serialToDate(46331.9999999)).toBe('2026-11-06');
  });

  it('same result in every time zone', () => {
    const result: string[] = [];
    for (const zone of ZONES) {
      vi.stubEnv('TZ', zone);
      result.push(
        [46331, 46331.9, 61, 1, 45000, 36526].map((s) => serialToDate(s)).join(','),
        [0, 1000, 1462].map((s) => serialToDate(s, true)).join(','),
        [0.5, 0.999, 0.25].map((s) => serialToTime(s)).join(','),
      );
    }
    expect(new Set(result.filter((_, i) => i % 3 === 0)).size).toBe(1);
    expect(new Set(result.filter((_, i) => i % 3 === 1)).size).toBe(1);
    expect(new Set(result.filter((_, i) => i % 3 === 2)).size).toBe(1);
  });

  it('the time zone really changes during the test', () => {
    const offsets = ZONES.map((z) => {
      vi.stubEnv('TZ', z);
      return new Date(2026, 0, 1).getTimezoneOffset();
    });
    expect(new Set(offsets).size).toBe(3);
  });
});

describe('serialToTime', () => {
  it('fraction of a day becomes HH:MM', () => {
    expect(serialToTime(0)).toBe('00:00');
    expect(serialToTime(0.5)).toBe('12:00');
    expect(serialToTime(0.25)).toBe('06:00');
    expect(serialToTime(7.5 / 24)).toBe('07:30');
    expect(serialToTime(17.25 / 24)).toBe('17:15');
  });

  it('rounded to the minute, and 24:00 wraps to 00:00', () => {
    expect(serialToTime(0.999999)).toBe('00:00');
    expect(serialToTime(8 / 24 + 29.6 / 1440)).toBe('08:30');
  });

  it('a full serial number uses only its fraction, except elapsed time', () => {
    expect(serialToTime(46331.5)).toBe('12:00');
    expect(serialToTime(1.5, true)).toBe('36:00');
  });

  it('negative gives null', () => {
    expect(serialToTime(-0.1)).toBeNull();
  });
});
