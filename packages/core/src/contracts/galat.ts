import { z } from './zod.ts';

export const skemaKodeGalat = z.enum([
  // File
  'file_terlalu_besar',
  'baris_terlalu_banyak',
  'file_terkunci',
  'file_rusak',
  'format_tidak_didukung',
  'tidak_ada_tabel',
  // Penyimpanan dan mesin data
  'kuota_penuh',
  'versi_berubah',
  'mesin_gagal_dimuat',
  'spec_tidak_valid',
  // Server
  'belum_masuk',
  'permintaan_tidak_valid',
  'tidak_ditemukan',
  'batas_ai_tercapai',
  'key_belum_ada',
  'key_ditolak',
  'penyedia_gagal',
  'jawaban_ai_tidak_valid',
  // Umum
  'jaringan',
  'tidak_dikenal',
]);
export type KodeGalat = z.infer<typeof skemaKodeGalat>;

/** Bentuk galat dari Edge Function dan worker. `pesan` sudah siap dibaca pengguna. */
export const skemaGalat = z.strictObject({ kode: skemaKodeGalat, pesan: z.string() });
export type Galat = z.infer<typeof skemaGalat>;

/**
 * Comlink hanya meneruskan `name`, `message`, dan `stack`, jadi `kode` ditaruh di `name` supaya
 * tetap terbaca di luar worker. Pakai `bacaGalat` untuk mengambilnya kembali.
 */
export class GalatTampak extends Error {
  readonly kode: KodeGalat;

  constructor(kode: KodeGalat, pesan: string) {
    super(pesan);
    this.kode = kode;
    this.name = `GalatTampak:${kode}`;
  }
}

export function bacaGalat(e: unknown): Galat | null {
  if (!(e instanceof Error) || !e.name.startsWith('GalatTampak:')) return null;
  const kode = skemaKodeGalat.safeParse(e.name.slice('GalatTampak:'.length));
  return kode.success ? { kode: kode.data, pesan: e.message } : null;
}
