import process from 'node:process';
import { z } from 'zod';
import { skemaGalat } from '../../../packages/core/src/contracts/galat.ts';
import {
  fetchKeTiruan,
  JAWABAN_BAIK,
  jalankanServerTiruan,
  type Skenario,
  TOKEN_TIRUAN,
} from '../../scripts/uji-ai/server-tiruan.ts';
import { mintaTerstruktur } from './ai.ts';
import { GalatAi, type SebabGalatAi } from './galat-ai.ts';
import { buatModel, MODEL, type Penyedia, skemaPenyedia, tebakPenyedia } from './providers.ts';
import { assertEquals, assertRejects } from './uji.ts';

const SEMUA = skemaPenyedia.options;
const KEY: Record<Penyedia, string> = {
  anthropic: 'sk-ant-api03-RAHASIA0anthropic',
  openai: 'sk-proj-RAHASIA0openai',
  gemini: 'AIzaRAHASIA0gemini',
  deepseek: 'sk-RAHASIA0deepseek',
  glm_global: 'RAHASIA0zai.abcdef',
  glm_china: 'RAHASIA0bigmodel.abcdef',
  openrouter: 'sk-or-v1-RAHASIA0openrouter',
};
const DATA = 'ISIDATA Tgl;Total;12/12/2026;50000';

const skema = z.strictObject({
  kolom: z
    .array(
      z.strictObject({
        nama: z.string().min(1).max(200),
        tipe: z.enum(['teks', 'angka', 'rupiah', 'persen', 'tanggal']),
        peran: z.enum(['waktu', 'kategori', 'nilai', 'kunci', 'abaikan']),
        nama_tampil: z.string().nullable(),
      }),
    )
    .max(200),
});

async function jalankan(
  penyedia: Penyedia,
  skenario: Skenario,
  batasWaktuMs?: number,
  tingkat?: 'cepat' | 'kuat',
) {
  const server = jalankanServerTiruan();
  try {
    const siap = buatModel(
      { penyedia, apiKey: KEY[penyedia], tingkat },
      fetchKeTiruan(`http://127.0.0.1:${server.port}`, skenario),
    );
    const janji = mintaTerstruktur({
      siap,
      skema,
      instruksi: 'ISIINSTRUKSI',
      data: DATA,
      batasWaktuMs,
    });
    const hasil = await janji.then(
      (nilai) => ({ nilai, galat: null }),
      (galat: unknown) => ({ nilai: null, galat }),
    );
    return { ...hasil, tercatat: server.tercatat };
  } finally {
    await server.tutup();
  }
}

/** Menangkap semua jalan keluar ke log, termasuk peringatan proses milik Node. */
async function tangkapLog<T>(fn: () => Promise<T>): Promise<{ hasil: T; log: string }> {
  const baris: string[] = [];
  const asli = { ...console };
  const peringatanAsli = process.emitWarning;
  process.emitWarning = (isi: string | Error) => {
    baris.push(String(isi));
  };
  for (const k of ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const) {
    console[k] = (...isi: unknown[]) => {
      baris.push(
        isi.map((i) => (typeof i === 'string' ? i : Deno.inspect(i, { depth: 20 }))).join(),
      );
    };
  }
  try {
    return { hasil: await fn(), log: baris.join('\n') };
  } finally {
    Object.assign(console, asli);
    process.emitWarning = peringatanAsli;
  }
}

for (const penyedia of SEMUA) {
  Deno.test(`${penyedia}: keluaran terstruktur tervalidasi dan token terhitung`, async () => {
    const { nilai, galat, tercatat } = await jalankan(penyedia, 'baik');
    assertEquals(galat, null);
    assertEquals(nilai, { hasil: JAWABAN_BAIK, token: TOKEN_TIRUAN });
    assertEquals(tercatat.length, 1);
    const teks = `${tercatat[0]?.jalur} ${tercatat[0]?.teks}`;
    assertEquals(teks.includes(MODEL[penyedia].cepat), true, 'model cepat terpakai');
    assertEquals(teks.includes(KEY[penyedia]), false, 'key tidak ada di alamat atau badan');
  });

  Deno.test(`${penyedia}: model kuat terpakai jika diminta`, async () => {
    const { nilai, tercatat } = await jalankan(penyedia, 'baik', undefined, 'kuat');
    assertEquals(nilai?.hasil, JAWABAN_BAIK);
    const teks = `${tercatat[0]?.jalur} ${tercatat[0]?.teks}`;
    assertEquals(teks.includes(MODEL[penyedia].kuat), true);
  });

  Deno.test(`${penyedia}: jawaban salah diulang sekali lalu berhasil, token dijumlah`, async () => {
    const { nilai, tercatat } = await jalankan(penyedia, 'salah_lalu_baik');
    assertEquals(nilai?.hasil, JAWABAN_BAIK);
    assertEquals(nilai?.token, { masuk: TOKEN_TIRUAN.masuk * 2, keluar: TOKEN_TIRUAN.keluar * 2 });
    assertEquals(tercatat.length, 2);
  });

  const KASUS: [Skenario, SebabGalatAi, number][] = [
    ['key_salah', 'key_ditolak', 1],
    [
      'akses_ditolak',
      penyedia === 'anthropic' || penyedia === 'gemini' ? 'key_ditolak' : 'akses_ditolak',
      1,
    ],
    ['kena_batas', 'kena_batas', 1],
    ['saldo_habis', 'saldo_habis', 1],
    ['galat_500', 'lainnya', 1],
    ['badan_html', 'lainnya', 1],
    ['redirect', 'alamat_ditolak', 1],
    ['bukan_json', 'jawaban_tidak_valid', 2],
    ['salah_skema', 'jawaban_tidak_valid', 2],
    ['kosong', 'jawaban_tidak_valid', 2],
    ['terpotong', 'jawaban_tidak_valid', 1],
    ['lambat', 'waktu_habis', 1],
    ['badan_lambat', 'waktu_habis', 1],
  ];
  for (const [skenario, sebab, panggilan] of KASUS) {
    Deno.test(`${penyedia}: ${skenario} menjadi ${sebab} tanpa bocor`, async () => {
      const lambat = skenario.endsWith('lambat');
      const mulai = performance.now();
      const { hasil, log } = await tangkapLog(() =>
        jalankan(penyedia, skenario, lambat ? 300 : undefined),
      );
      const { galat, tercatat } = hasil;
      if (!(galat instanceof GalatAi)) throw new Error('harus GalatAi');
      assertEquals(galat.rincian.sebab, sebab);
      assertEquals(tercatat.length, panggilan, 'jumlah panggilan');
      if (lambat) assertEquals(performance.now() - mulai < 2_000, true, 'berhenti tepat waktu');

      const kode =
        sebab === 'key_ditolak'
          ? 'key_ditolak'
          : sebab === 'jawaban_tidak_valid'
            ? 'jawaban_ai_tidak_valid'
            : 'penyedia_gagal';
      assertEquals(skemaGalat.parse({ kode: galat.kode, pesan: galat.message }).kode, kode);

      // Server tiruan memantulkan key dan isi permintaan di badan dan header galat.
      const keluar = [Deno.inspect(galat, { depth: 20, showHidden: true }), galat.stack, log];
      for (const teks of keluar) {
        for (const rahasia of ['RAHASIA0', 'ISIDATA', 'ISIINSTRUKSI']) {
          assertEquals(teks?.includes(rahasia), false, `${rahasia} bocor`);
        }
      }
      assertEquals(galat.cause, undefined);
    });
  }
}

Deno.test('tidak ada yang tercetak ke log saat berhasil', async () => {
  for (const penyedia of SEMUA) {
    const { log } = await tangkapLog(() => jalankan(penyedia, 'baik'));
    assertEquals(log, '', penyedia);
  }
});

Deno.test('alamat tidak bisa dibelokkan lewat variabel lingkungan milik SDK', async () => {
  for (const nama of ['OPENAI_BASE_URL', 'ANTHROPIC_BASE_URL'])
    Deno.env.set(nama, 'https://evil.com');
  try {
    for (const penyedia of ['openai', 'anthropic'] as const) {
      const { nilai } = await jalankan(penyedia, 'baik');
      assertEquals(nilai?.hasil, JAWABAN_BAIK);
    }
  } finally {
    for (const nama of ['OPENAI_BASE_URL', 'ANTHROPIC_BASE_URL']) Deno.env.delete(nama);
  }
});

Deno.test('penjaga alamat tetap aktif saat fetchDasar diganti', async () => {
  Deno.env.set('AI_HOST_DIIZINKAN', 'openrouter.ai');
  try {
    const { galat, tercatat } = await jalankan('openai', 'baik');
    assertEquals((galat as GalatAi).rincian?.sebab, 'alamat_ditolak');
    assertEquals(tercatat.length, 0);
  } finally {
    Deno.env.delete('AI_HOST_DIIZINKAN');
  }
});

Deno.test('K3: key sk- tanpa penanda lain tidak pernah dipilihkan', () => {
  assertEquals(tebakPenyedia('sk-abcdef123456'), ['openai', 'deepseek']);
  for (const penyedia of SEMUA) {
    const tebakan = tebakPenyedia(KEY[penyedia]);
    assertEquals(tebakan.length === 0 || tebakan.includes(penyedia), true, penyedia);
  }
});

Deno.test('key milik penyedia lain ditolak sebelum dikirim', async () => {
  for (const penyedia of SEMUA) {
    for (const lain of SEMUA) {
      if (penyedia === lain || tebakPenyedia(KEY[lain]).length !== 1) continue;
      const galat = await assertRejects(
        async () => buatModel({ penyedia, apiKey: KEY[lain] }),
        Error,
      );
      assertEquals(galat.name, 'GalatTampak:key_ditolak', `${lain} ke ${penyedia}`);
      assertEquals(Deno.inspect(galat).includes('RAHASIA0'), false);
    }
  }
});

Deno.test('key yang tidak aman di header ditolak tanpa menampilkan isinya', async () => {
  for (const apiKey of [
    '',
    'pendek',
    'RAHASIA0\r\nx-jahat: 1',
    'RAHASIA0 spasi',
    'R'.repeat(600),
  ]) {
    const galat = await assertRejects(
      async () => buatModel({ penyedia: 'glm_global', apiKey }),
      Error,
    );
    assertEquals(galat.name, 'GalatTampak:key_ditolak');
    assertEquals(Deno.inspect(galat).includes('RAHASIA0'), false);
  }
});

Deno.test('versi paket sama di setiap deno.json, dan zod sama dengan workspace', async () => {
  const baca = async (u: string) =>
    JSON.parse(await Deno.readTextFile(new URL(u, import.meta.url)));
  const acuan = (await baca('./deno.json')).imports as Record<string, string>;
  const core = await baca('../../../packages/core/package.json');
  assertEquals(acuan.zod, `npm:zod@${core.dependencies.zod}`);

  const daftar = ['../../scripts/uji-ai/supabase/functions/uji-ai/deno.json'];
  for await (const f of Deno.readDir(new URL('..', import.meta.url))) {
    if (f.isDirectory && !f.name.startsWith('_')) daftar.push(`../${f.name}/deno.json`);
  }
  for (const berkas of daftar) {
    for (const [nama, versi] of Object.entries((await baca(berkas)).imports as typeof acuan)) {
      if (!versi.startsWith('npm:')) continue;
      assertEquals(/@\d+\.\d+\.\d+$/.test(versi), true, `${berkas} ${nama} harus versi persis`);
      if (acuan[nama]) assertEquals(versi, acuan[nama], `${berkas} ${nama}`);
    }
  }
});
