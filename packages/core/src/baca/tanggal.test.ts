import { afterEach, describe, expect, it, vi } from 'vitest';
import { serialKeJam, serialKeTanggal } from './tanggal';

const ZONA = ['Asia/Jakarta', 'UTC', 'America/Los_Angeles'];

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('serialKeTanggal', () => {
  it('sistem 1900', () => {
    expect(serialKeTanggal(1)).toBe('1900-01-01');
    expect(serialKeTanggal(59)).toBe('1900-02-28');
    expect(serialKeTanggal(61)).toBe('1900-03-01');
    expect(serialKeTanggal(25569)).toBe('1970-01-01');
    expect(serialKeTanggal(45000)).toBe('2023-03-15');
    expect(serialKeTanggal(46331)).toBe('2026-11-05');
    expect(serialKeTanggal(2958465)).toBe('9999-12-31');
  });

  it('bug 29 Februari 1900: nomor 60 tidak ada di kalender', () => {
    expect(serialKeTanggal(60)).toBeNull();
    expect(serialKeTanggal(60.5)).toBeNull();
  });

  it('sistem 1904 selisih 1462 hari', () => {
    expect(serialKeTanggal(0, true)).toBe('1904-01-01');
    expect(serialKeTanggal(45000 - 1462, true)).toBe('2023-03-15');
    expect(serialKeTanggal(60, true)).toBe('1904-03-01');
  });

  it('di luar jangkauan atau bukan angka menjadi null', () => {
    expect(serialKeTanggal(0)).toBeNull();
    expect(serialKeTanggal(-5)).toBeNull();
    expect(serialKeTanggal(-1, true)).toBeNull();
    expect(serialKeTanggal(2958466)).toBeNull();
    expect(serialKeTanggal(Number.NaN)).toBeNull();
    expect(serialKeTanggal(Number.POSITIVE_INFINITY)).toBeNull();
  });

  it('bagian jam dibuang dan tidak membulat ke hari berikutnya', () => {
    expect(serialKeTanggal(46331.99)).toBe('2026-11-05');
    expect(serialKeTanggal(46331.9999999)).toBe('2026-11-06');
  });

  it('hasil sama di semua zona waktu', () => {
    const hasil: string[] = [];
    for (const zona of ZONA) {
      vi.stubEnv('TZ', zona);
      hasil.push(
        [46331, 46331.9, 61, 1, 45000, 36526].map((s) => serialKeTanggal(s)).join(','),
        [0, 1000, 1462].map((s) => serialKeTanggal(s, true)).join(','),
        [0.5, 0.999, 0.25].map((s) => serialKeJam(s)).join(','),
      );
    }
    expect(new Set(hasil.filter((_, i) => i % 3 === 0)).size).toBe(1);
    expect(new Set(hasil.filter((_, i) => i % 3 === 1)).size).toBe(1);
    expect(new Set(hasil.filter((_, i) => i % 3 === 2)).size).toBe(1);
  });

  it('zona waktu benar-benar berganti selama tes', () => {
    const selisih = ZONA.map((z) => {
      vi.stubEnv('TZ', z);
      return new Date(2026, 0, 1).getTimezoneOffset();
    });
    expect(new Set(selisih).size).toBe(3);
  });
});

describe('serialKeJam', () => {
  it('pecahan hari menjadi HH:MM', () => {
    expect(serialKeJam(0)).toBe('00:00');
    expect(serialKeJam(0.5)).toBe('12:00');
    expect(serialKeJam(0.25)).toBe('06:00');
    expect(serialKeJam(7.5 / 24)).toBe('07:30');
    expect(serialKeJam(17.25 / 24)).toBe('17:15');
  });

  it('dibulatkan ke menit dan 24:00 kembali ke 00:00', () => {
    expect(serialKeJam(0.999999)).toBe('00:00');
    expect(serialKeJam(8 / 24 + 29.6 / 1440)).toBe('08:30');
  });

  it('nomor seri penuh hanya memakai pecahannya, kecuali jam berlalu', () => {
    expect(serialKeJam(46331.5)).toBe('12:00');
    expect(serialKeJam(1.5, true)).toBe('36:00');
  });

  it('negatif menjadi null', () => {
    expect(serialKeJam(-0.1)).toBeNull();
  });
});
