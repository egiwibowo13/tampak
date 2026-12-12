import { skemaKolomId, skemaNilaiSel, skemaSatuanWaktu } from './dasar.ts';
import { z } from './zod.ts';

const angka = z.number().nullable();

/** `null` selalu berarti "Belum ada data", tidak pernah 0. */
export const skemaHasilWidget = z.discriminatedUnion('bentuk', [
  z.strictObject({
    bentuk: z.literal('angka'),
    nilai: angka,
    pembanding: z
      .strictObject({
        nilai: angka,
        /** Pecahan: 0.12 berarti naik 12%. `null` jika pembandingnya kosong atau 0. */
        perubahan: angka,
      })
      .nullable(),
  }),
  z.strictObject({
    bentuk: z.literal('seri'),
    /** Tanggal awal periode (`YYYY-MM-DD`) jika `satuan_waktu` terisi. `null` untuk sel kosong. */
    kategori: z.array(z.string().nullable()),
    seri: z.array(z.strictObject({ nama: z.string().nullable(), nilai: z.array(angka) })),
    satuan_waktu: skemaSatuanWaktu.nullable(),
    /** Kategori terakhir adalah gabungan sisa di luar `batas`. */
    ada_lainnya: z.boolean(),
  }),
  z.strictObject({ bentuk: z.literal('tabel'), total_baris: z.number().int().min(0) }),
]);
export type HasilWidget = z.infer<typeof skemaHasilWidget>;

export const skemaBarisTabel = z.strictObject({
  row_id: z.string(),
  sumber: z.enum(['excel', 'web']),
  nilai: z.record(skemaKolomId, skemaNilaiSel),
});
export type BarisTabel = z.infer<typeof skemaBarisTabel>;

export const skemaEditBaris = z.strictObject({
  id: z.uuid(),
  sheet_id: z.uuid(),
  row_key: z.string().min(1),
  aksi: z.enum(['ubah', 'tambah']),
  /** Hanya kolom yang berubah untuk `ubah`. Nilai sudah dikonversi sesuai tipe kolom. */
  data: z.record(skemaKolomId, skemaNilaiSel),
  dibuat_pada: z.iso.datetime({ offset: true }),
});
export type EditBaris = z.infer<typeof skemaEditBaris>;
