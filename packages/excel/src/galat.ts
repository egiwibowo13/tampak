import { BATAS, GalatTampak, type KodeGalat } from '@tampak/core';

const ribuan = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const MB = 1024 * 1024;

export const galat = {
  terlaluBesar: () =>
    new GalatTampak(
      'file_terlalu_besar',
      `File ini lebih dari ${BATAS.ukuranFile / MB} MB. Hapus sheet atau kolom yang tidak dipakai di Excel, simpan, lalu upload lagi.`,
    ),
  terlaluBanyakBaris: (sheet: string) =>
    new GalatTampak(
      'baris_terlalu_banyak',
      `Sheet "${sheet}" punya lebih dari ${ribuan(BATAS.jumlahBaris)} baris. Hapus baris yang tidak dipakai atau pecah jadi beberapa file, lalu upload lagi.`,
    ),
  terkunci: () =>
    new GalatTampak(
      'file_terkunci',
      'File ini terkunci kata sandi. Buka di Excel, hapus kata sandinya, lalu upload lagi.',
    ),
  rusak: () =>
    new GalatTampak(
      'file_rusak',
      'File ini tidak bisa dibuka. Kemungkinan rusak atau terpotong saat diunduh. Buka di Excel, simpan ulang, lalu upload lagi.',
    ),
  kosong: () =>
    new GalatTampak(
      'file_rusak',
      'File ini kosong. Pilih file yang berisi data, lalu upload lagi.',
    ),
  formatTidakDidukung: () =>
    new GalatTampak(
      'format_tidak_didukung',
      'Format file ini belum didukung. Upload file Excel (.xlsx atau .xls) atau file CSV.',
    ),
} satisfies Record<string, (...a: never[]) => GalatTampak>;

export type { KodeGalat };
