import { skemaKolomId, skemaKunci, skemaPeran, skemaTipe } from './dasar.ts';
import { skemaCaraHitung } from './deteksi.ts';
import { buatSkemaWidget, periksaBentukWidget } from './widget.ts';
import { z } from './zod.ts';

/** 60 untuk alias yang jelas, 40 untuk yang ambigu. */
export const skemaBobotSinonim = z.union([z.literal(40), z.literal(60)]);

const skemaAlias = z.record(z.string().min(1), skemaBobotSinonim);

/** Kunci kolom template ke daftar alias beserta bobotnya. */
export const skemaSinonim = z.record(skemaKunci, skemaAlias);
export type Sinonim = z.infer<typeof skemaSinonim>;

export const skemaKolomTemplate = z.strictObject({
  kunci: skemaKunci,
  nama: z.string().min(1),
  tipe: skemaTipe,
  peran: skemaPeran,
  cara_hitung: skemaCaraHitung.optional(),
  wajib: z.boolean(),
  /** Menimpa kamus bersama untuk alias yang sama, hanya di template ini. */
  sinonim: skemaAlias.optional(),
  /** Nama nilai baku ke semua tulisan yang dianggap sama. */
  nilai_dikenal: z.record(z.string(), z.array(z.string().min(1)).min(1)).optional(),
});
export type KolomTemplate = z.infer<typeof skemaKolomTemplate>;

const skema = buatSkemaWidget(skemaKunci);

const skemaWidgetCadangan = skema.isiWidget.superRefine(periksaBentukWidget);

export const skemaWidgetTemplate = skema.isiWidget
  .extend({
    /** Dipakai jika ada kolom widget ini yang tidak terpetakan. */
    cadangan: skemaWidgetCadangan.optional(),
  })
  .superRefine(periksaBentukWidget);
export type WidgetTemplate = z.infer<typeof skemaWidgetTemplate>;

type Rujukan = z.infer<typeof skemaWidgetCadangan>;

/** Semua kunci kolom yang dirujuk sebuah widget template, tanpa `cadangan`. */
export function kunciDipakai(w: Rujukan): string[] {
  const kunci = new Set<string>();
  const filter = (daftar: Rujukan['filter']) => {
    for (const f of daftar ?? []) {
      kunci.add(f.kolom);
      if ('kolom_pembanding' in f) kunci.add(f.kolom_pembanding);
    }
  };
  if (w.x !== undefined) kunci.add(w.x);
  if (w.kelompok !== undefined) kunci.add(w.kelompok);
  filter(w.filter);
  for (const u of w.ukuran) {
    for (const d of 'a' in u ? [u.a, u.b] : [u]) {
      if ('kolom' in d) kunci.add(d.kolom);
      filter(d.filter);
    }
  }
  return [...kunci];
}

export const skemaTemplate = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
    versi: z.number().int().min(1),
    nama: z.string().min(1),
    bidang: z.string().min(1),
    deskripsi: z.string().min(1),
    kolom: z.array(skemaKolomTemplate).min(1),
    dashboard: z.strictObject({
      halaman: z
        .array(
          z.strictObject({ judul: z.string().min(1), widget: z.array(skemaWidgetTemplate).min(1) }),
        )
        .min(1),
    }),
    contoh_file: z.string().optional(),
  })
  .superRefine((t, ctx) => {
    const dikenal = new Set(t.kolom.map((k) => k.kunci));
    if (dikenal.size !== t.kolom.length)
      ctx.addIssue({ code: 'custom', path: ['kolom'], message: 'kunci kolom tidak boleh kembar' });
    t.dashboard.halaman.forEach((h, i) => {
      h.widget.forEach((w, j) => {
        for (const bagian of w.cadangan ? [w, w.cadangan] : [w]) {
          for (const kunci of kunciDipakai(bagian)) {
            if (!dikenal.has(kunci))
              ctx.addIssue({
                code: 'custom',
                path: ['dashboard', 'halaman', i, 'widget', j],
                message: `kolom "${kunci}" tidak ada di template`,
              });
          }
        }
      });
    });
  });
export type Template = z.infer<typeof skemaTemplate>;

/** `cocok` mulai skor 80, `perlu_dicek` 50 sampai 79, sisanya `belum_dipilih`. */
export const skemaStatusCocok = z.enum(['cocok', 'perlu_dicek', 'belum_dipilih']);
export type StatusCocok = z.infer<typeof skemaStatusCocok>;

export const skemaPemetaan = z.array(
  z.strictObject({
    kunci: skemaKunci,
    kolom_id: skemaKolomId.nullable(),
    skor: z.number().min(0).max(100),
    status: skemaStatusCocok,
  }),
);
export type Pemetaan = z.infer<typeof skemaPemetaan>;

export const skemaHasilCocok = z.strictObject({
  template_id: z.string(),
  template_versi: z.number().int().min(1),
  skor: z.number().min(0).max(100),
  disarankan: z.boolean(),
  pemetaan: skemaPemetaan,
});
export type HasilCocok = z.infer<typeof skemaHasilCocok>;
