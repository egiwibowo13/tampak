import { skemaKolomId, skemaNilaiSel, skemaPeran, skemaTipe } from './dasar.ts';
import { z } from './zod.ts';

/** Petunjuk dari format sel Excel. `null` untuk sel kosong. */
export const skemaGayaSel = z.enum(['umum', 'tanggal', 'jam', 'mata_uang', 'persen', 'galat']);
export type GayaSel = z.infer<typeof skemaGayaSel>;

/** Indeks mulai dari 0, kedua ujung ikut. */
export const skemaRentang = z.strictObject({
  baris_awal: z.number().int().min(0),
  kolom_awal: z.number().int().min(0),
  baris_akhir: z.number().int().min(0),
  kolom_akhir: z.number().int().min(0),
});
export type Rentang = z.infer<typeof skemaRentang>;

/**
 * Isi sheet apa adanya. `sel[i][j]` adalah baris Excel ke i+1 dan kolom ke j+1. Baris boleh lebih
 * pendek dari yang lain. `gaya` berukuran sama dengan `sel`.
 * Sel bertipe tanggal sudah diubah menjadi `YYYY-MM-DD`, teks belum diurai.
 */
export const skemaSheetMentah = z.strictObject({
  nama: z.string(),
  indeks: z.number().int().min(0),
  tersembunyi: z.boolean(),
  sel: z.array(z.array(skemaNilaiSel)),
  gaya: z.array(z.array(skemaGayaSel.nullable())),
  gabungan: z.array(skemaRentang),
});
export type SheetMentah = z.infer<typeof skemaSheetMentah>;

/** Cara membaca sel teks, ditentukan per kolom dan bukan per sel. */
export const skemaFormatTeks = z.strictObject({
  desimal: z.enum([',', '.']),
  urutan_tanggal: z.enum(['hari_dulu', 'bulan_dulu']),
});
export type FormatTeks = z.infer<typeof skemaFormatTeks>;

export const skemaCaraHitung = z.enum(['jumlah', 'rata_rata', 'min', 'maks', 'hitung_unik']);
export type CaraHitung = z.infer<typeof skemaCaraHitung>;

export const skemaKolom = z.strictObject({
  id: skemaKolomId,
  /** Huruf kolom di Excel, misalnya `C`. */
  kolom_asli: z.string().regex(/^[A-Z]{1,3}$/),
  nama_asli: z.string(),
  nama_tampil: z.string().min(1),
  tipe: skemaTipe,
  peran: skemaPeran,
  /** Hanya untuk peran `nilai`. */
  cara_hitung: skemaCaraHitung.optional(),
  format_teks: skemaFormatTeks,
  urutan: z.number().int().min(0),
  keyakinan: z.number().min(0).max(100),
});
export type Kolom = z.infer<typeof skemaKolom>;

/** Sel yang tidak bisa dibaca sesuai tipe kolomnya. `baris` adalah nomor baris di Excel. */
export const skemaSelBermasalah = z.strictObject({
  kolom: skemaKolomId,
  baris: z.number().int().min(1),
  nilai: z.string(),
});
export type SelBermasalah = z.infer<typeof skemaSelBermasalah>;

export const skemaPeringatan = z.strictObject({
  kode: z.enum([
    'sel_bermasalah',
    'tanggal_ambigu',
    'tabel_lain',
    'judul_lemah',
    'judul_kosong',
    'judul_kembar',
    'bulan_menyamping',
    'baris_melebihi_batas',
  ]),
  kolom: skemaKolomId.optional(),
  jumlah: z.number().int().optional(),
});
export type Peringatan = z.infer<typeof skemaPeringatan>;

export const skemaHasilDeteksi = z.strictObject({
  nama_sheet: z.string(),
  indeks_sheet: z.number().int().min(0),
  /** Area tabel termasuk baris judul, misalnya `A4:G316`. */
  area: z.string().regex(/^[A-Z]{1,3}[1-9]\d*:[A-Z]{1,3}[1-9]\d*$/),
  /** Nomor baris judul di Excel. Untuk judul bertumpuk, baris yang paling bawah. */
  baris_judul: z.number().int().min(1),
  jumlah_baris_judul: z.number().int().min(1).max(3),
  kolom: z.array(skemaKolom),
  /**
   * Baris data yang sudah dibersihkan, searah dengan `kolom`. Nilainya **belum** dikonversi,
   * supaya pengguna bisa mengganti tipe tanpa membaca ulang file. Pakai `konversiNilai` dari core.
   */
  baris: z.array(z.array(skemaNilaiSel)),
  /** Nomor baris Excel untuk setiap isi `baris`. */
  nomor_baris: z.array(z.number().int().min(1)),
  dibuang: z.array(
    z.strictObject({
      baris: z.number().int().min(1),
      alasan: z.enum(['kosong', 'total', 'judul_berulang', 'catatan']),
    }),
  ),
  masalah: z.array(skemaSelBermasalah),
  peringatan: z.array(skemaPeringatan),
  keyakinan: z.number().min(0).max(100),
});
export type HasilDeteksi = z.infer<typeof skemaHasilDeteksi>;

/** Pilihan pengguna di Rapikan tabel. `barisJudul` memakai nomor baris Excel. */
export type PaksaDeteksi = { barisJudul?: number; area?: string };
