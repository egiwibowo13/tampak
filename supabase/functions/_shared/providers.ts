import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogle } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import { z } from 'zod';
import { GalatTampak } from '../../../packages/core/src/contracts/galat.ts';
import { bacaHostDiizinkan, buatFetchAman, type FetchDasar } from './fetch-aman.ts';
import daftarModel from './models.json' with { type: 'json' };

/** Key Z.ai (global) dan BigModel (China) tidak bisa saling dipakai, jadi dianggap dua penyedia. */
export const skemaPenyedia = z.enum([
  'anthropic',
  'openai',
  'gemini',
  'deepseek',
  'glm_global',
  'glm_china',
  'openrouter',
]);
export type Penyedia = z.infer<typeof skemaPenyedia>;

/**
 * Alamat selalu ditulis di sini dan selalu dikirim ke SDK. Jika kosong, SDK membaca
 * `OPENAI_BASE_URL` atau `ANTHROPIC_BASE_URL` dari lingkungan.
 */
const ALAMAT: Record<Penyedia, string> = {
  anthropic: 'https://api.anthropic.com/v1',
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  deepseek: 'https://api.deepseek.com',
  glm_global: 'https://api.z.ai/api/paas/v4',
  glm_china: 'https://open.bigmodel.cn/api/paas/v4',
  openrouter: 'https://openrouter.ai/api/v1',
};

export const MODEL: Record<Penyedia, { cepat: string; kuat: string }> = daftarModel;

export const NAMA_PENYEDIA: Record<Penyedia, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  deepseek: 'DeepSeek',
  glm_global: 'Z.ai',
  glm_china: 'BigModel',
  openrouter: 'OpenRouter',
};

/** Karakter yang aman di header HTTP. Panjangnya dibatasi karena nilainya datang dari browser. */
const skemaApiKey = z
  .string()
  .trim()
  .regex(/^[\x21-\x7e]{8,512}$/);

/**
 * Satu hasil berarti pasti, lebih dari satu berarti pengguna harus memilih (K3), dan kosong
 * berarti formatnya tidak dikenal. Jangan pernah mencoba key ke setiap hasil.
 */
export function tebakPenyedia(apiKey: string): Penyedia[] {
  const key = apiKey.trim();
  if (key.startsWith('sk-ant-')) return ['anthropic'];
  if (key.startsWith('sk-or-')) return ['openrouter'];
  if (key.startsWith('sk-proj-')) return ['openai'];
  if (key.startsWith('AIza')) return ['gemini'];
  if (key.startsWith('sk-')) return ['openai', 'deepseek'];
  return [];
}

type OpsiPenyedia = Record<string, Record<string, string | boolean | Record<string, boolean>>>;

export type ModelSiap = {
  penyedia: Penyedia;
  model: Exclude<LanguageModel, string>;
  opsiPenyedia: OpsiPenyedia;
  /** Penyedia hanya punya mode `json_object`, jadi skemanya harus ditulis di instruksi. */
  skemaDiInstruksi: boolean;
};

export type PilihanModel = {
  penyedia: Penyedia;
  apiKey: string;
  /** Id model tidak diterima dari luar. Di Gemini id itu menjadi bagian alamat. */
  tingkat?: 'cepat' | 'kuat';
};

/** Key yang jelas milik penyedia lain ditolak di sini, supaya tidak pernah terkirim ke sana. */
function periksaKey({ penyedia, apiKey }: PilihanModel): string {
  const nama = NAMA_PENYEDIA[penyedia];
  const key = skemaApiKey.safeParse(apiKey);
  if (!key.success) {
    throw new GalatTampak(
      'key_ditolak',
      `API key ini tidak lengkap. Salin lagi dari situs ${nama}, lalu tempel ulang.`,
    );
  }
  const tebakan = tebakPenyedia(key.data);
  if (tebakan.length > 0 && !tebakan.includes(penyedia)) {
    throw new GalatTampak(
      'key_ditolak',
      `API key ini bukan milik ${nama}. Pilih penyedia yang sesuai, lalu coba lagi.`,
    );
  }
  return key.data;
}

/** `fetchDasar` hanya untuk tes. Alamat tetap diperiksa sebelum fungsi itu dipanggil. */
export function buatModel(pilihan: PilihanModel, fetchDasar?: FetchDasar): ModelSiap {
  const { penyedia } = pilihan;
  const idModel = MODEL[penyedia][pilihan.tingkat ?? 'cepat'];
  const umum = {
    apiKey: periksaKey(pilihan),
    baseURL: ALAMAT[penyedia],
    fetch: buatFetchAman(bacaHostDiizinkan(Deno.env.get('AI_HOST_DIIZINKAN')), fetchDasar),
  };

  switch (penyedia) {
    case 'anthropic':
      return {
        penyedia,
        model: createAnthropic(umum)(idModel),
        opsiPenyedia: {},
        skemaDiInstruksi: false,
      };
    case 'openai':
      return {
        penyedia,
        model: createOpenAI(umum)(idModel),
        // Bawaan Responses API menyimpan isi permintaan di akun OpenAI.
        opsiPenyedia: { openai: { store: false } },
        skemaDiInstruksi: false,
      };
    case 'gemini':
      return {
        penyedia,
        model: createGoogle(umum)(idModel),
        opsiPenyedia: {},
        skemaDiInstruksi: false,
      };
    case 'openrouter':
      return {
        penyedia,
        model: createOpenAICompatible({ ...umum, name: penyedia, supportsStructuredOutputs: true })(
          idModel,
        ),
        // Tanpa ini OpenRouter boleh memilih endpoint yang mengabaikan skema.
        opsiPenyedia: { openrouter: { provider: { require_parameters: true } } },
        skemaDiInstruksi: false,
      };
    case 'deepseek':
    case 'glm_global':
    case 'glm_china':
      return {
        penyedia,
        model: createOpenAICompatible({ ...umum, name: penyedia })(idModel),
        opsiPenyedia: {},
        skemaDiInstruksi: true,
      };
  }
}
