import { describe, expect, it } from 'vitest';
import {
  bacaGalat,
  GalatTampak,
  kunciDipakai,
  skemaFilter,
  skemaHasilWidget,
  skemaKolomId,
  skemaTemplate,
  skemaUkuran,
  skemaWidgetSpec,
} from './index';

const kpi = {
  versi: 1,
  jenis: 'kpi',
  judul: 'Omzet',
  sheet_id: 's1',
  ukuran: [{ hitung: 'jumlah', kolom: 'c_total' }],
};

describe('kolom id', () => {
  it.each(['c_1', 'c_total', 'c_0f9a'])('menerima %s', (id) => {
    expect(skemaKolomId.safeParse(id).success).toBe(true);
  });
  it.each(['total', 'c_', 'c_a"b', 'c_a b', 'c_A', 'c_1; drop table x'])('menolak %s', (id) => {
    expect(skemaKolomId.safeParse(id).success).toBe(false);
  });
});

describe('filter', () => {
  it.each([
    { kolom: 'c_1', op: 'salah_satu', nilai: ['Jakarta'] },
    { kolom: 'c_1', op: 'antara', dari: '2026-11-01', sampai: '2026-11-30' },
    { kolom: 'c_1', op: 'lte', nilai: 10 },
    { kolom: 'c_1', op: 'lte', kolom_pembanding: 'c_2' },
  ])('menerima $op', (f) => {
    expect(skemaFilter.parse(f)).toEqual(f);
  });
  it('menolak pembanding ganda dan daftar kosong', () => {
    expect(
      skemaFilter.safeParse({ kolom: 'c_1', op: 'lte', nilai: 1, kolom_pembanding: 'c_2' }).success,
    ).toBe(false);
    expect(skemaFilter.safeParse({ kolom: 'c_1', op: 'salah_satu', nilai: [] }).success).toBe(
      false,
    );
  });
});

describe('ukuran', () => {
  it('menerima rasio satu tingkat, menolak yang bersarang', () => {
    const dasar = { hitung: 'jumlah_baris' };
    const rasio = { hitung: 'rasio', a: dasar, b: dasar };
    expect(skemaUkuran.safeParse(rasio).success).toBe(true);
    expect(skemaUkuran.safeParse({ hitung: 'rasio', a: rasio, b: dasar }).success).toBe(false);
  });
});

describe('WidgetSpec', () => {
  it('menerima kpi dan mempertahankan isinya', () => {
    expect(skemaWidgetSpec.parse(kpi)).toEqual(kpi);
  });
  it.each([
    ['jenis fase 3', { ...kpi, jenis: 'heatmap' }],
    ['field asing seperti sql', { ...kpi, sql: 'select 1' }],
    ['kpi dengan dua ukuran', { ...kpi, ukuran: [...kpi.ukuran, ...kpi.ukuran] }],
    ['kpi tanpa ukuran', { ...kpi, ukuran: [] }],
    ['bandingkan tanpa kolom waktu', { ...kpi, bandingkan: 'periode_lalu' }],
    ['garis tanpa x', { ...kpi, jenis: 'garis' }],
    ['tabel dengan ukuran', { ...kpi, jenis: 'tabel' }],
    ['batas 0', { ...kpi, batas: 0 }],
    [
      'kelompok dengan dua ukuran',
      {
        ...kpi,
        jenis: 'batang',
        x: 'c_1',
        kelompok: 'c_2',
        ukuran: [...kpi.ukuran, ...kpi.ukuran],
      },
    ],
  ])('menolak %s', (_nama, spec) => {
    expect(skemaWidgetSpec.safeParse(spec).success).toBe(false);
  });
});

describe('template', () => {
  const template = {
    id: 'stok-gudang',
    versi: 1,
    nama: 'Stok gudang',
    bidang: 'Stok',
    deskripsi: 'Barang yang hampir habis.',
    kolom: [
      { kunci: 'stok', nama: 'Stok', tipe: 'angka', peran: 'nilai', wajib: true },
      { kunci: 'minimum', nama: 'Minimum', tipe: 'angka', peran: 'nilai', wajib: false },
    ],
    dashboard: {
      halaman: [
        {
          judul: 'Ringkasan',
          widget: [
            {
              versi: 1,
              jenis: 'kpi',
              judul: 'Stok menipis',
              ukuran: [
                {
                  hitung: 'jumlah_baris',
                  filter: [{ kolom: 'stok', op: 'lte', kolom_pembanding: 'minimum' }],
                },
              ],
              cadangan: {
                versi: 1,
                jenis: 'kpi',
                judul: 'Total stok',
                ukuran: [{ hitung: 'jumlah', kolom: 'stok' }],
              },
            },
          ],
        },
      ],
    },
  };

  it('menerima template dengan cadangan', () => {
    expect(skemaTemplate.safeParse(template).error).toBeUndefined();
  });
  it('menemukan kolom pembanding di dalam filter ukuran', () => {
    const t = skemaTemplate.parse(template);
    const w = t.dashboard.halaman[0]?.widget[0];
    expect(w && kunciDipakai(w)).toEqual(['stok', 'minimum']);
  });
  it('menolak widget yang merujuk kolom di luar template', () => {
    const salah = { ...template, kolom: [template.kolom[0]] };
    expect(skemaTemplate.safeParse(salah).error?.issues[0]?.message).toContain('minimum');
  });
  it('menolak kunci kembar', () => {
    const kembar = { ...template, kolom: [...template.kolom, template.kolom[0]] };
    expect(skemaTemplate.safeParse(kembar).success).toBe(false);
  });
});

describe('HasilWidget', () => {
  it('menerima null sebagai belum ada data', () => {
    const hasil = { bentuk: 'angka', nilai: null, pembanding: null };
    expect(skemaHasilWidget.parse(hasil)).toEqual(hasil);
  });
  it('menolak NaN dan Infinity', () => {
    for (const nilai of [Number.NaN, Number.POSITIVE_INFINITY])
      expect(skemaHasilWidget.safeParse({ bentuk: 'angka', nilai, pembanding: null }).success).toBe(
        false,
      );
  });
});

describe('galat', () => {
  it('kode tetap terbaca setelah melewati batas worker', () => {
    const asli = new GalatTampak('file_terkunci', 'File ini terkunci kata sandi.');
    const tiruan = Object.assign(new Error(asli.message), { name: asli.name });
    expect(bacaGalat(tiruan)).toEqual({ kode: 'file_terkunci', pesan: asli.message });
  });
  it('mengabaikan galat lain', () => {
    expect(bacaGalat(new Error('x'))).toBeNull();
    expect(bacaGalat('x')).toBeNull();
  });
});
