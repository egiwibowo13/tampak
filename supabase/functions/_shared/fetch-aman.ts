/**
 * Penjaga alamat untuk semua panggilan ke penyedia AI (SSRF, plan 2.2 nomor 4).
 *
 * Tidak ada variabel lingkungan yang melonggarkan aturan ini. Tes mengganti `fetchDasar` lewat
 * kode, dan penggantinya baru dipanggil setelah alamat lolos pemeriksaan yang sama.
 */

export const HOST_BAWAAN = [
  'api.anthropic.com',
  'api.openai.com',
  'generativelanguage.googleapis.com',
  'api.deepseek.com',
  'api.z.ai',
  'open.bigmodel.cn',
  'openrouter.ai',
] as const;

export type FetchDasar = (url: string, init: RequestInit) => Promise<Response>;

/** Pesannya tidak memuat alamat, karena alamat bisa berisi kredensial. */
export class AlamatDitolak extends Error {
  override readonly name = 'AlamatDitolak';
}

/** Nama host publik biasa: minimal dua label dan TLD berupa huruf, jadi IP tidak pernah cocok. */
const POLA_HOST = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const TLD_INTERNAL = /\.(?:local|localhost|internal|intranet|lan|home|corp|test|invalid|example)$/;

/** `AI_HOST_DIIZINKAN` dipisah koma. Isi yang salah menggagalkan start, bukan diabaikan. */
export function bacaHostDiizinkan(nilai: string | undefined): ReadonlySet<string> {
  if (nilai === undefined || nilai.trim() === '') return new Set(HOST_BAWAAN);
  const host = nilai.split(',').map((h) => h.trim().toLowerCase());
  for (const h of host) {
    if (!POLA_HOST.test(h) || TLD_INTERNAL.test(h)) {
      throw new Error('AI_HOST_DIIZINKAN hanya boleh berisi nama host publik, dipisah koma');
    }
  }
  return new Set(host);
}

export function periksaAlamat(alamat: string | URL, diizinkan: ReadonlySet<string>): URL {
  const url = URL.canParse(alamat) ? new URL(alamat) : null;
  if (!url) throw new AlamatDitolak('alamat tidak valid');
  if (url.protocol !== 'https:') throw new AlamatDitolak('hanya https');
  if (url.username !== '' || url.password !== '') throw new AlamatDitolak('ada kredensial');
  if (url.port !== '') throw new AlamatDitolak('port tidak diizinkan');
  if (!POLA_HOST.test(url.hostname)) throw new AlamatDitolak('host bukan nama domain');
  if (!diizinkan.has(url.hostname)) throw new AlamatDitolak('host tidak diizinkan');
  return url;
}

const fetchJaringan: FetchDasar = (url, init) => fetch(url, init);

export function buatFetchAman(
  diizinkan: ReadonlySet<string>,
  fetchDasar: FetchDasar = fetchJaringan,
): typeof globalThis.fetch {
  return async (masukan, init) => {
    // `Request` membawa pengaturan redirect dan header sendiri, dan SDK tidak memakainya.
    if (masukan instanceof Request) throw new AlamatDitolak('bentuk permintaan tidak didukung');
    const url = periksaAlamat(masukan, diizinkan);
    const respons = await fetchDasar(url.href, { ...init, redirect: 'manual' });
    if (respons.type === 'opaqueredirect' || (respons.status >= 300 && respons.status < 400)) {
      await respons.body?.cancel();
      throw new AlamatDitolak('redirect tidak diikuti');
    }
    return respons;
  };
}
