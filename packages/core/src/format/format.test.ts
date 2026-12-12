import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatAngka,
  formatPeriode,
  formatPersen,
  formatRupiah,
  formatRupiahRingkas,
  formatTanggal,
  formatUkuranFile,
  TEKS_KOSONG,
} from './index';

afterEach(() => vi.unstubAllEnvs());

describe('angka', () => {
  it('ribuan dan desimal Indonesia', () => {
    expect(formatAngka(12480)).toBe('12.480');
    expect(formatAngka(94.5, { maksDesimal: 1 })).toBe('94,5');
    expect(formatAngka(94, { maksDesimal: 2 })).toBe('94');
    expect(formatAngka(94, { maksDesimal: 2, minDesimal: 2 })).toBe('94,00');
    expect(formatAngka(1234567.891, { maksDesimal: 2 })).toBe('1.234.567,89');
    expect(formatAngka(-1500)).toBe('-1.500');
    expect(formatAngka(1.005, { maksDesimal: 2 })).toBe('1,01');
  });

  it('bawaan paling banyak 2 desimal tanpa nol di ekor', () => {
    expect(formatAngka(12.5)).toBe('12,5');
    expect(formatAngka(0.1 + 0.2)).toBe('0,3');
    expect(formatAngka(12480)).toBe('12.480');
    expect(formatAngka(1234567.891)).toBe('1.234.567,89');
    expect(formatAngka(-12.5)).toBe('-12,5');
    expect(formatAngka(0)).toBe('0');
    expect(formatAngka(0.004)).toBe('0,004');
    expect(formatAngka(-0.004)).toBe('-0,004');
    expect(formatAngka(0.00042)).toBe('0,0004');
    expect(formatAngka(0.005)).toBe('0,01');
    expect(formatAngka(0.004, { maksDesimal: 0 })).toBe('0');
  });

  it('pemanggil internal tidak berubah', () => {
    expect(formatPersen(0.945)).toBe('94,5%');
    expect(formatPersen(0.5)).toBe('50%');
    expect(formatUkuranFile(1.5 * 1024 * 1024)).toBe('1,5 MB');
    expect(formatUkuranFile(10 * 1024 * 1024)).toBe('10 MB');
    expect(formatUkuranFile(900)).toBe('900 B');
    expect(formatRupiah(1999.6)).toBe('Rp 2.000');
    expect(formatRupiahRingkas(84_200_000)).toBe('Rp 84,2 jt');
  });

  it('nol negatif tidak tampil sebagai -0', () => {
    expect(formatAngka(-0)).toBe('0');
    expect(formatAngka(-0.4, { maksDesimal: 0 })).toBe('0');
    expect(formatAngka(-0.001, { maksDesimal: 1 })).toBe('0');
    expect(formatPersen(-0.00001)).toBe('0%');
    expect(formatRupiah(-0.2)).toBe('Rp 0');
  });

  it('persen dari pecahan', () => {
    expect(formatPersen(0.945)).toBe('94,5%');
    expect(formatPersen(0.125)).toBe('12,5%');
    expect(formatPersen(1)).toBe('100%');
    expect(formatPersen(0.0833, 2)).toBe('8,33%');
    expect(formatPersen(-0.05)).toBe('-5%');
  });

  it('nilai kosong', () => {
    for (const f of [
      formatAngka,
      formatPersen,
      formatRupiah,
      formatRupiahRingkas,
      formatUkuranFile,
    ]) {
      expect(f(null)).toBe(TEKS_KOSONG);
      expect(f(Number.NaN)).toBe(TEKS_KOSONG);
      expect(f(Number.POSITIVE_INFINITY)).toBe(TEKS_KOSONG);
    }
    expect(TEKS_KOSONG).toBe('Belum ada data');
    expect(formatTanggal(null)).toBe(TEKS_KOSONG);
    expect(formatPeriode(null, 'bulan')).toBe(TEKS_KOSONG);
  });
});

describe('rupiah', () => {
  it('penuh', () => {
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
  ])('ringkas %d menjadi %s', (n, hasil) => {
    expect(formatRupiahRingkas(n)).toBe(hasil);
  });

  it('pembulatan tidak menghasilkan 1.000 satuan', () => {
    expect(formatRupiahRingkas(999_950_000)).toBe('Rp 1 M');
    expect(formatRupiahRingkas(999_950)).toBe('Rp 1 jt');
    expect(formatRupiahRingkas(999_500)).toBe('Rp 1 jt');
    expect(formatRupiahRingkas(999_400)).toBe('Rp 999 rb');
    expect(formatRupiahRingkas(999.6)).toBe('Rp 1 rb');
    expect(formatRupiahRingkas(999_950_000_000)).toBe('Rp 1 T');
    expect(formatRupiahRingkas(-999_950_000)).toBe('-Rp 1 M');
  });
});

describe('tanggal dan periode', () => {
  it('tanggal', () => {
    expect(formatTanggal('2026-11-22')).toBe('22/11/2026');
    expect(formatTanggal('2026-01-05')).toBe('05/01/2026');
    expect(formatTanggal('bukan tanggal')).toBe('bukan tanggal');
  });

  it('periode per satuan', () => {
    expect(formatPeriode('2026-11-22', 'hari')).toBe('22/11/2026');
    expect(formatPeriode('2026-11-22', 'minggu')).toBe('Mgg 22/11/2026');
    expect(formatPeriode('2026-11-01', 'bulan')).toBe('Nov 2026');
    expect(formatPeriode('2026-08-15', 'bulan')).toBe('Agu 2026');
    expect(formatPeriode('2026-05-01', 'bulan')).toBe('Mei 2026');
    expect(formatPeriode('2026-11-01', 'tahun')).toBe('2026');
    expect(formatPeriode('2026-11', 'bulan')).toBe('Nov 2026');
  });
});

describe('ukuran file', () => {
  it('satuan', () => {
    expect(formatUkuranFile(10 * 1024 * 1024)).toBe('10 MB');
    expect(formatUkuranFile(1.5 * 1024 * 1024)).toBe('1,5 MB');
    expect(formatUkuranFile(512 * 1024)).toBe('512 KB');
    expect(formatUkuranFile(900)).toBe('900 B');
    expect(formatUkuranFile(15 * 1024 ** 3)).toBe('15 GB');
  });
});

describe('tidak bergantung pada zona waktu atau locale', () => {
  it('hasil sama di tiga zona', () => {
    const hasil = ['Asia/Jakarta', 'UTC', 'America/Los_Angeles'].map((z) => {
      vi.stubEnv('TZ', z);
      return [
        formatTanggal('2026-11-22'),
        formatPeriode('2026-11-01', 'bulan'),
        formatRupiahRingkas(84_200_000),
        formatAngka(12480),
      ].join('|');
    });
    expect(new Set(hasil).size).toBe(1);
  });
});
