import { z } from './zod.ts';

export const skemaTipe = z.enum(['teks', 'angka', 'rupiah', 'persen', 'tanggal']);
export type Tipe = z.infer<typeof skemaTipe>;

export const skemaPeran = z.enum(['waktu', 'kategori', 'nilai', 'kunci', 'abaikan']);
export type Peran = z.infer<typeof skemaPeran>;

export const skemaSatuanWaktu = z.enum(['hari', 'minggu', 'bulan', 'tahun']);
export type SatuanWaktu = z.infer<typeof skemaSatuanWaktu>;

/** Id kolom, unik di dalam satu sheet dan dipakai sebagai nama kolom Parquet. */
export const skemaKolomId = z.string().regex(/^c_[a-z0-9]{1,40}$/);

/** Kunci kolom di template, misalnya `tanggal` atau `jam_masuk`. */
export const skemaKunci = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);

/** Tanggal kalender tanpa jam dan zona waktu: `YYYY-MM-DD`. */
export const skemaTanggal = z.iso.date();

/**
 * Nilai satu sel. Tanggal selalu `YYYY-MM-DD`, jam selalu `HH:MM`, dan persen selalu pecahan
 * (12,5% disimpan 0.125).
 */
export const skemaNilaiSel = z.union([z.string(), z.number(), z.boolean(), z.null()]);
export type NilaiSel = z.infer<typeof skemaNilaiSel>;
