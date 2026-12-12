import { skemaKolomId, skemaSatuanWaktu } from './dasar.ts';
import { z } from './zod.ts';

export const skemaJenisWidget = z.enum([
  'kpi',
  'garis',
  'area',
  'batang',
  'batang_mendatar',
  'donut',
  'peringkat',
  'tabel',
]);
export type JenisWidget = z.infer<typeof skemaJenisWidget>;

const skemaOpBanding = z.enum(['lt', 'lte', 'gt', 'gte']);
const skemaNilaiBanding = z.union([z.string(), z.number()]);

/**
 * Spec tersimpan menunjuk kolom dengan id (`c_...`), spec di template dengan `kunci`.
 * Bentuknya sama, jadi skemanya dibuat dari jenis rujukan kolomnya.
 */
export function buatSkemaWidget<K extends z.ZodType<string>>(kolom: K) {
  const filter = z.union([
    z.strictObject({
      kolom,
      op: z.literal('salah_satu'),
      nilai: z.array(z.string()).min(1),
      /** Samakan huruf besar kecil dan spasi di tepi. Diisi `ikatTemplate` dari `nilai_dikenal`. */
      longgar: z.boolean().optional(),
    }),
    /** Kedua ujung ikut terhitung. */
    z.strictObject({
      kolom,
      op: z.literal('antara'),
      dari: skemaNilaiBanding,
      sampai: skemaNilaiBanding,
    }),
    z.strictObject({ kolom, op: skemaOpBanding, nilai: skemaNilaiBanding }),
    z.strictObject({ kolom, op: skemaOpBanding, kolom_pembanding: kolom }),
  ]);

  const ukuranDasar = z.union([
    z.strictObject({
      hitung: z.enum(['jumlah', 'rata_rata', 'min', 'maks', 'hitung_unik']),
      kolom,
      filter: z.array(filter).optional(),
    }),
    z.strictObject({ hitung: z.literal('jumlah_baris'), filter: z.array(filter).optional() }),
  ]);

  const ukuran = z.union([
    ukuranDasar,
    z.strictObject({ hitung: z.enum(['rasio', 'selisih']), a: ukuranDasar, b: ukuranDasar }),
  ]);

  const isiWidget = z.strictObject({
    versi: z.literal(1),
    jenis: skemaJenisWidget,
    judul: z.string().trim().min(1).max(120),
    /** Sumbu kategori atau waktu. Pada `kpi`, kolom waktu untuk `bandingkan`. */
    x: kolom.optional(),
    /** Lebih dari satu berarti beberapa seri. Kosong untuk `tabel`. */
    ukuran: z.array(ukuran).max(6),
    kelompok: kolom.optional(),
    satuan_waktu: skemaSatuanWaktu.optional(),
    filter: z.array(filter).max(20).optional(),
    urut: z.enum(['naik', 'turun']).optional(),
    batas: z.number().int().min(1).max(1000).optional(),
    /**
     * Pembanding dihitung dari filter global `antara` pada kolom `x`.
     * Tanpa filter itu, pembandingnya `null`.
     */
    bandingkan: z.enum(['periode_lalu', 'tahun_lalu']).optional(),
    format: z.enum(['rupiah', 'angka', 'persen']).optional(),
  });

  return { filter, ukuranDasar, ukuran, isiWidget };
}

type BentukWidget = {
  jenis: JenisWidget;
  ukuran: unknown[];
  x?: string | undefined;
  kelompok?: string | undefined;
  bandingkan?: string | undefined;
};

/** Aturan antar field yang berlaku untuk spec tersimpan dan spec di template. */
export function periksaBentukWidget(w: BentukWidget, ctx: z.RefinementCtx): void {
  const salah = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });

  if (w.jenis === 'tabel') {
    if (w.ukuran.length > 0) salah('ukuran', 'tabel tidak memakai ukuran');
    return;
  }
  if (w.ukuran.length === 0) salah('ukuran', `${w.jenis} butuh minimal satu ukuran`);
  if (w.jenis === 'kpi') {
    if (w.ukuran.length > 1) salah('ukuran', 'kpi hanya memakai satu ukuran');
    if (w.kelompok !== undefined) salah('kelompok', 'kpi tidak memakai kelompok');
    if (w.bandingkan !== undefined && w.x === undefined)
      salah('x', 'bandingkan butuh kolom waktu di x');
    return;
  }
  if (w.x === undefined) salah('x', `${w.jenis} butuh kolom x`);
  if (w.bandingkan !== undefined) salah('bandingkan', 'bandingkan hanya untuk kpi');
  if (w.kelompok !== undefined && w.ukuran.length > 1)
    salah('kelompok', 'kelompok hanya bisa dipakai dengan satu ukuran');
  if ((w.jenis === 'donut' || w.jenis === 'peringkat') && w.ukuran.length > 1)
    salah('ukuran', `${w.jenis} hanya memakai satu ukuran`);
  if ((w.jenis === 'donut' || w.jenis === 'peringkat') && w.kelompok !== undefined)
    salah('kelompok', `${w.jenis} tidak memakai kelompok`);
}

const skema = buatSkemaWidget(skemaKolomId);

export const skemaFilter = skema.filter;
export type Filter = z.infer<typeof skemaFilter>;

export const skemaUkuranDasar = skema.ukuranDasar;
export type UkuranDasar = z.infer<typeof skemaUkuranDasar>;

export const skemaUkuran = skema.ukuran;
export type Ukuran = z.infer<typeof skemaUkuran>;

export const skemaWidgetSpec = skema.isiWidget
  .extend({ sheet_id: z.string().min(1) })
  .superRefine(periksaBentukWidget);
export type WidgetSpec = z.infer<typeof skemaWidgetSpec>;
