import { AppError, LIMITS } from '@tampak/core';

const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const MB = 1024 * 1024;

export const fileError = {
  tooLarge: () =>
    new AppError(
      'file_too_large',
      `File ini lebih dari ${LIMITS.fileSize / MB} MB. Hapus sheet atau kolom yang tidak dipakai di Excel, simpan, lalu upload lagi.`,
    ),
  tooManyRows: (sheet: string) =>
    new AppError(
      'too_many_rows',
      `Sheet "${sheet}" punya lebih dari ${thousands(LIMITS.rowCount)} baris. Hapus baris yang tidak dipakai atau pecah jadi beberapa file, lalu upload lagi.`,
    ),
  locked: () =>
    new AppError(
      'file_locked',
      'File ini terkunci kata sandi. Buka di Excel, hapus kata sandinya, lalu upload lagi.',
    ),
  corrupt: () =>
    new AppError(
      'file_corrupt',
      'File ini tidak bisa dibuka. Kemungkinan rusak atau terpotong saat diunduh. Buka di Excel, simpan ulang, lalu upload lagi.',
    ),
  empty: () =>
    new AppError('file_corrupt', 'File ini kosong. Pilih file yang berisi data, lalu upload lagi.'),
  unsupported: () =>
    new AppError(
      'unsupported_format',
      'Format file ini belum didukung. Upload file Excel (.xlsx atau .xls) atau file CSV.',
    ),
} satisfies Record<string, (...a: never[]) => AppError>;
