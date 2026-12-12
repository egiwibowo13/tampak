/** Hanya untuk pembuktian lokal. Fungsi ini menerima alamat server tiruan, jadi jangan di-deploy. */
import { z } from 'zod';
import { mintaTerstruktur } from '../../../../../functions/_shared/ai.ts';
import { GalatAi } from '../../../../../functions/_shared/galat-ai.ts';
import { buatModel, skemaPenyedia } from '../../../../../functions/_shared/providers.ts';
import { fetchKeTiruan, type Skenario } from '../../../server-tiruan.ts';

const muatMs = performance.now();
let permintaanKe = 0;

const skemaBadan = z.strictObject({
  penyedia: skemaPenyedia,
  apiKey: z.string(),
  tingkat: z.enum(['cepat', 'kuat']).optional(),
  batasWaktuMs: z.number().optional(),
  tiruan: z.strictObject({ asal: z.string(), skenario: z.string() }).optional(),
});

const skema = z.strictObject({
  kolom: z.array(
    z.strictObject({
      nama: z.string(),
      tipe: z.enum(['teks', 'angka', 'rupiah', 'persen', 'tanggal']),
      peran: z.enum(['waktu', 'kategori', 'nilai', 'kunci', 'abaikan']),
      nama_tampil: z.string().nullable(),
    }),
  ),
});

Deno.serve(async (req) => {
  permintaanKe++;
  const { penyedia, apiKey, tingkat, batasWaktuMs, tiruan } = skemaBadan.parse(await req.json());
  const mulai = performance.now();
  const ukur = () => ({
    permintaanKe,
    muatMs: Math.round(muatMs),
    panggilanMs: Math.round(performance.now() - mulai),
  });
  try {
    const siap = buatModel(
      { penyedia, apiKey, tingkat },
      tiruan && fetchKeTiruan(tiruan.asal, tiruan.skenario as Skenario),
    );
    const { hasil, token } = await mintaTerstruktur({
      siap,
      skema,
      batasWaktuMs,
      instruksi: 'Tentukan tipe dan peran setiap kolom. Isi nama_tampil dengan nama yang rapi.',
      data: JSON.stringify({ kolom: ['Tgl', 'Total'], contoh: [['12/12/2026', 'Rp 50.000']] }),
    });
    return Response.json({ hasil, token, ukur: ukur() });
  } catch (e) {
    if (e instanceof GalatAi) {
      return Response.json({ kode: e.kode, pesan: e.message, rincian: e.rincian, ukur: ukur() });
    }
    return Response.json({ kode: 'tidak_dikenal', jenis: (e as Error)?.name, ukur: ukur() });
  }
});
