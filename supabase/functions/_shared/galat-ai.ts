import { APICallError, NoObjectGeneratedError, NoOutputGeneratedError } from 'ai';
import { GalatTampak, type KodeGalat } from '../../../packages/core/src/contracts/galat.ts';
import { AlamatDitolak } from './fetch-aman.ts';
import { NAMA_PENYEDIA, type Penyedia } from './providers.ts';

export type SebabGalatAi =
  | 'key_ditolak'
  | 'akses_ditolak'
  | 'saldo_habis'
  | 'kena_batas'
  | 'waktu_habis'
  | 'alamat_ditolak'
  | 'jawaban_tidak_valid'
  | 'lainnya';

/** Satu satunya bagian galat AI yang boleh dicatat ke log. */
export type RincianGalatAi = { penyedia: Penyedia; sebab: SebabGalatAi; status: number | null };

const KODE: Record<SebabGalatAi, KodeGalat> = {
  key_ditolak: 'key_ditolak',
  akses_ditolak: 'penyedia_gagal',
  saldo_habis: 'penyedia_gagal',
  kena_batas: 'penyedia_gagal',
  waktu_habis: 'penyedia_gagal',
  alamat_ditolak: 'penyedia_gagal',
  jawaban_tidak_valid: 'jawaban_ai_tidak_valid',
  lainnya: 'penyedia_gagal',
};

const PESAN: Record<SebabGalatAi, (nama: string) => string> = {
  key_ditolak: (n) => `${n} menolak API key ini. Periksa key di situs ${n}, lalu tempel ulang.`,
  akses_ditolak: (n) => `${n} menolak permintaan ini. Periksa pengaturan akunmu di situs ${n}.`,
  saldo_habis: (n) => `Saldo atau kuota akun ${n} habis. Periksa di situs ${n}, lalu coba lagi.`,
  kena_batas: (n) => `${n} sedang membatasi permintaan. Tunggu satu menit, lalu coba lagi.`,
  waktu_habis: (n) => `${n} terlalu lama menjawab. Coba lagi sebentar lagi.`,
  alamat_ditolak: (n) => `${n} tidak bisa dihubungi. Coba lagi sebentar lagi.`,
  jawaban_tidak_valid: (n) => `Jawaban dari ${n} tidak bisa dibaca. Coba lagi.`,
  lainnya: (n) => `${n} sedang bermasalah. Coba lagi sebentar lagi.`,
};

/**
 * Galat SDK memuat header, isi permintaan, dan jawaban mentah. Kelas ini sengaja tidak menyimpan
 * `cause`, supaya galat aslinya tidak ikut tercatat.
 */
export class GalatAi extends GalatTampak {
  readonly rincian: RincianGalatAi;

  constructor(rincian: RincianGalatAi) {
    super(KODE[rincian.sebab], PESAN[rincian.sebab](NAMA_PENYEDIA[rincian.penyedia]));
    this.rincian = rincian;
  }
}

/** Kode saldo habis yang datang bersama status 429, sama dengan status kena batas. */
const KODE_SALDO_OPENAI = new Set([
  'insufficient_quota',
  'credit_balance_exhausted',
  'organization_spend_limit_exceeded',
  'project_spend_limit_exceeded',
  'api_key_spend_limit_exceeded',
  'organization_usage_limit_exceeded',
]);
const KODE_SALDO_GLM = new Set([
  '1113',
  '1308',
  '1310',
  '1316',
  '1317',
  '1318',
  '1319',
  '1320',
  '1321',
]);

function bacaBadan(teks: string | undefined): { kode: string; alasan: string[] } {
  try {
    const galat = JSON.parse(teks ?? '')?.error;
    const rincian: unknown[] = Array.isArray(galat?.details) ? galat.details : [];
    return {
      kode: String(galat?.code ?? ''),
      alasan: rincian.map((d) => String((d as { reason?: unknown } | null)?.reason ?? '')),
    };
  } catch {
    return { kode: '', alasan: [] };
  }
}

function sebabDariStatus(penyedia: Penyedia, e: APICallError): SebabGalatAi {
  const { kode, alasan } = bacaBadan(e.responseBody);
  const glm = penyedia === 'glm_global' || penyedia === 'glm_china';

  switch (e.statusCode) {
    case 401:
      return 'key_ditolak';
    case 400:
      // `generateContent` membalas 400 untuk key yang salah, bukan 401.
      return penyedia === 'gemini' && alasan.includes('API_KEY_INVALID')
        ? 'key_ditolak'
        : 'lainnya';
    case 402:
      return 'saldo_habis';
    case 403:
      // Di OpenAI berarti wilayah, di OpenRouter berarti moderasi. Keduanya bukan salah key.
      return penyedia === 'anthropic' || penyedia === 'gemini' ? 'key_ditolak' : 'akses_ditolak';
    case 429:
      if (penyedia === 'openai' && KODE_SALDO_OPENAI.has(kode)) return 'saldo_habis';
      if (glm && KODE_SALDO_GLM.has(kode)) return 'saldo_habis';
      return 'kena_batas';
    default:
      return 'lainnya';
  }
}

export function keGalatAi(e: unknown, penyedia: Penyedia): GalatAi {
  if (e instanceof GalatAi) return e;
  if (e instanceof AlamatDitolak) {
    return new GalatAi({ penyedia, sebab: 'alamat_ditolak', status: null });
  }
  if (NoObjectGeneratedError.isInstance(e) || NoOutputGeneratedError.isInstance(e)) {
    return new GalatAi({ penyedia, sebab: 'jawaban_tidak_valid', status: null });
  }
  if (APICallError.isInstance(e)) {
    const status = e.statusCode ?? null;
    return new GalatAi({ penyedia, sebab: sebabDariStatus(penyedia, e), status });
  }
  return new GalatAi({ penyedia, sebab: 'lainnya', status: null });
}
