/**
 * Pembuktian 1.2 di Edge Runtime lokal. Butuh `pnpm supabase start` yang sudah jalan.
 *
 *   tanpa argumen  semua penyedia ke server tiruan
 *   asli           penyedia yang key-nya diisi di `TAMPAK_UJI_KEY_*`, ke alamat sungguhan
 *
 * `functions serve` mengambil alih kontainer edge runtime milik stack dan menghapusnya di akhir.
 */
import { type Penyedia, skemaPenyedia } from '../../functions/_shared/providers.ts';
import {
  JAWABAN_BAIK,
  jalankanServerTiruan,
  type ServerTiruan,
  type Skenario,
} from './server-tiruan.ts';

const AKAR = new URL('../../..', import.meta.url).pathname;
const FUNGSI = 'http://127.0.0.1:54321/functions/v1';
const KONTAINER = 'supabase_edge_runtime_tampak';
const BATAS_CPU_MS = 2_000;

const KEY_TIRUAN: Record<Penyedia, string> = {
  anthropic: 'sk-ant-RAHASIA0',
  openai: 'sk-proj-RAHASIA0',
  gemini: 'AIzaRAHASIA0',
  deepseek: 'sk-RAHASIA0',
  glm_global: 'RAHASIA0.zai',
  glm_china: 'RAHASIA0.bigmodel',
  openrouter: 'sk-or-RAHASIA0',
};
const SKENARIO: [Skenario, string][] = [
  ['key_salah', 'key_ditolak'],
  ['kena_batas', 'penyedia_gagal'],
  ['bukan_json', 'jawaban_ai_tidak_valid'],
  ['salah_skema', 'jawaban_ai_tidak_valid'],
  ['redirect', 'penyedia_gagal'],
  ['lambat', 'penyedia_gagal'],
  ['badan_lambat', 'penyedia_gagal'],
];

type Balasan = {
  hasil?: unknown;
  token?: { masuk: number; keluar: number };
  kode?: string;
  rincian?: unknown;
  ukur: { permintaanKe: number; muatMs: number; panggilanMs: number };
};

async function panggil(penyedia: Penyedia, isi: Record<string, unknown>) {
  const mulai = performance.now();
  const respons = await fetch(`${FUNGSI}/uji-${penyedia}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ penyedia, ...isi }),
  });
  const teks = await respons.text();
  if (!respons.ok) throw new Error(`Edge Runtime membalas ${respons.status}: ${teks}`);
  return { balasan: JSON.parse(teks) as Balasan, teks, totalMs: performance.now() - mulai };
}

/** CPU seluruh kontainer, jadi angkanya batas atas untuk satu worker. */
async function cpuKontainerMs(): Promise<number> {
  const { stdout } = await new Deno.Command('docker', {
    args: ['exec', KONTAINER, 'cat', '/sys/fs/cgroup/cpu.stat'],
  }).output();
  return Number(new TextDecoder().decode(stdout).match(/usage_usec (\d+)/)?.[1]) / 1_000;
}

async function layani() {
  const proses = new Deno.Command('pnpm', {
    args: ['supabase', 'functions', 'serve', '--workdir', 'supabase/scripts/uji-ai'],
    cwd: AKAR,
    stdin: 'null',
    stdout: 'piped',
    stderr: 'piped',
  }).spawn();
  let log = '';
  const baca = async (aliran: ReadableStream<Uint8Array>) => {
    for await (const potongan of aliran.pipeThrough(new TextDecoderStream())) log += potongan;
  };
  const selesaiBaca = Promise.all([baca(proses.stdout), baca(proses.stderr)]);
  const batas = Date.now() + 90_000;
  while (!log.includes('Using supabase-edge-runtime')) {
    if (Date.now() > batas) {
      proses.kill('SIGINT');
      throw new Error(`functions serve tidak siap:\n${log}`);
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return {
    log: () => log,
    tutup: async () => {
      proses.kill('SIGINT');
      await proses.status;
      await selesaiBaca;
    },
  };
}

const gagal: string[] = [];
function harus(syarat: boolean, ket: string) {
  if (!syarat) gagal.push(ket);
}

async function buktiTiruan(server: ServerTiruan, log: () => string) {
  const asal = `http://host.docker.internal:${server.port}`;
  const semuaBalasan: string[] = [];
  const tabel: Record<string, string | number>[] = [];

  for (const penyedia of skemaPenyedia.options) {
    const apiKey = KEY_TIRUAN[penyedia];
    const cpuAwal = await cpuKontainerMs();
    const dingin = await panggil(penyedia, { apiKey, tiruan: { asal, skenario: 'baik' } });
    const cpu = (await cpuKontainerMs()) - cpuAwal;
    const hangat = await panggil(penyedia, { apiKey, tiruan: { asal, skenario: 'baik' } });
    harus(dingin.balasan.ukur.permintaanKe === 1, `${penyedia}: worker tidak dingin`);
    for (const { balasan } of [dingin, hangat]) {
      const sama = JSON.stringify(balasan.hasil) === JSON.stringify(JAWABAN_BAIK);
      harus(sama, `${penyedia}: hasil salah ${JSON.stringify(balasan)}`);
    }
    harus(cpu < BATAS_CPU_MS, `${penyedia}: CPU ${cpu} ms melewati batas`);
    tabel.push({
      penyedia,
      'dingin (ms)': Math.round(dingin.totalMs),
      'muat modul (ms)': dingin.balasan.ukur.muatMs,
      'CPU dingin, batas atas (ms)': Math.round(cpu),
      'hangat (ms)': Math.round(hangat.totalMs),
    });

    for (const [skenario, kode] of SKENARIO) {
      const batasWaktuMs = skenario.endsWith('lambat') ? 500 : undefined;
      const r = await panggil(penyedia, { apiKey, batasWaktuMs, tiruan: { asal, skenario } });
      harus(r.balasan.kode === kode, `${penyedia} ${skenario}: ${r.teks}`);
      semuaBalasan.push(r.teks);
    }
  }
  console.table(tabel);
  for (const [nama, teks] of [
    ['log', log()],
    ['respons', semuaBalasan.join()],
  ] as const) {
    harus(!teks.includes('RAHASIA0'), `key muncul di ${nama}`);
    harus(!teks.includes('Rp 50.000'), `data muncul di ${nama}`);
  }
  harus(!log().includes('CPU time'), 'runtime memperingatkan batas CPU');
}

async function buktiAsli(log: () => string) {
  const dipakai: string[] = [];
  for (const penyedia of skemaPenyedia.options) {
    const apiKey = Deno.env.get(`TAMPAK_UJI_KEY_${penyedia.toUpperCase()}`)?.trim();
    if (!apiKey) {
      console.log(`${penyedia}: dilewati, TAMPAK_UJI_KEY_${penyedia.toUpperCase()} kosong`);
      continue;
    }
    dipakai.push(apiKey);
    for (const tingkat of ['cepat', 'kuat'] as const) {
      const { balasan } = await panggil(penyedia, { apiKey, tingkat });
      const { hasil, token, kode, rincian, ukur } = balasan;
      harus(hasil !== undefined, `${penyedia} ${tingkat}: ${kode} ${JSON.stringify(rincian)}`);
      console.log(penyedia, tingkat, `${ukur.panggilanMs} ms`, { hasil, token, kode, rincian });
    }
    const rusak = `${apiKey.slice(0, -6)}XXXXXX`;
    const { balasan } = await panggil(penyedia, { apiKey: rusak });
    harus(balasan.kode === 'key_ditolak', `${penyedia} key rusak: ${JSON.stringify(balasan)}`);
    console.log(penyedia, 'key rusak', balasan.kode, balasan.rincian);
  }
  harus(dipakai.length > 0, 'tidak ada key yang diisi');
  harus(!dipakai.some((k) => log().includes(k)), 'key muncul di log');
}

const asli = Deno.args[0] === 'asli';
// Kontainer menjangkau mesin ini lewat host.docker.internal, jadi tidak cukup 127.0.0.1.
const server = asli ? null : jalankanServerTiruan('0.0.0.0');
const layanan = await layani();
try {
  if (server) await buktiTiruan(server, layanan.log);
  else await buktiAsli(layanan.log);
} finally {
  await layanan.tutup();
  await server?.tutup();
}
if (gagal.length > 0) {
  console.error(`GAGAL:\n${gagal.join('\n')}`);
  Deno.exit(1);
}
console.log('LULUS');
