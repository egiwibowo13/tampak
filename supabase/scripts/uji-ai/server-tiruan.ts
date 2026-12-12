/**
 * Server tiruan untuk semua penyedia AI. Bentuk permintaan dan jawabannya mengikuti dokumentasi
 * resmi per 12 Desember 2026. Permintaan yang tidak akan diterima penyedia asli dibalas 422 atau
 * 404, supaya kesalahan bentuk ketahuan di sini.
 *
 * Badan galatnya sengaja memantulkan key dan isi permintaan, untuk menguji kebocoran.
 */
import type { FetchDasar } from '../../functions/_shared/fetch-aman.ts';

export type Skenario =
  | 'baik'
  | 'key_salah'
  | 'akses_ditolak'
  | 'kena_batas'
  | 'saldo_habis'
  | 'bukan_json'
  | 'salah_skema'
  | 'salah_lalu_baik'
  | 'kosong'
  | 'terpotong'
  | 'badan_html'
  | 'galat_500'
  | 'redirect'
  | 'lambat'
  | 'badan_lambat';

export const JAWABAN_BAIK = {
  kolom: [
    { nama: 'Tgl', tipe: 'tanggal', peran: 'waktu', nama_tampil: 'Tanggal' },
    { nama: 'Total', tipe: 'rupiah', peran: 'nilai', nama_tampil: null },
  ],
};
export const TOKEN_TIRUAN = { masuk: 120, keluar: 45 };

type Json = Record<string, unknown>;
type Protokol = 'anthropic' | 'openai' | 'gemini' | 'chat';
type Selesai = 'stop' | 'length';

const PROTOKOL: Record<string, Protokol> = {
  'api.anthropic.com': 'anthropic',
  'api.openai.com': 'openai',
  'generativelanguage.googleapis.com': 'gemini',
  'api.deepseek.com': 'chat',
  'api.z.ai': 'chat',
  'open.bigmodel.cn': 'chat',
  'openrouter.ai': 'chat',
};
const JALUR: Record<string, RegExp> = {
  'api.anthropic.com': /^\/v1\/messages$/,
  'api.openai.com': /^\/v1\/responses$/,
  'generativelanguage.googleapis.com': /^\/v1beta\/models\/[\w.-]+:generateContent$/,
  'api.deepseek.com': /^\/chat\/completions$/,
  'api.z.ai': /^\/api\/paas\/v4\/chat\/completions$/,
  'open.bigmodel.cn': /^\/api\/paas\/v4\/chat\/completions$/,
  'openrouter.ai': /^\/api\/v1\/chat\/completions$/,
};

export type Tercatat = { host: string; jalur: string; header: Headers; badan: Json; teks: string };

function ambilKey(protokol: Protokol, header: Headers): string | null {
  if (protokol === 'anthropic') return header.get('x-api-key');
  if (protokol === 'gemini') return header.get('x-goog-api-key');
  return header.get('authorization')?.match(/^Bearer (.+)$/)?.[1] ?? null;
}

/** Mode ketat OpenAI: setiap field wajib ada di `required` dan objek tertutup. */
function skemaKetat(s: unknown): boolean {
  if (typeof s !== 'object' || s === null) return true;
  if (Array.isArray(s)) return s.every(skemaKetat);
  const o = s as Json;
  if (o.type === 'object') {
    const field = Object.keys((o.properties ?? {}) as Json);
    const wajib = (o.required ?? []) as string[];
    if (o.additionalProperties !== false || field.some((f) => !wajib.includes(f))) return false;
  }
  return Object.values(o).every(skemaKetat);
}

function bentukSalah(host: string, b: Json, teks: string): string | null {
  const ambil = (...jalur: string[]) =>
    jalur.reduce<unknown>((o, k) => (o as Json | undefined)?.[k], b);
  switch (host) {
    case 'api.anthropic.com':
      if (typeof b.max_tokens !== 'number') return 'max_tokens wajib';
      if (b.tool_choice) return 'forced tool use ditolak model terbaru';
      return ambil('output_config', 'format', 'type') === 'json_schema' ? null : 'tanpa skema';
    case 'api.openai.com':
      if (b.store !== false) return 'store harus false';
      if (ambil('text', 'format', 'type') !== 'json_schema') return 'tanpa skema';
      return skemaKetat(ambil('text', 'format', 'schema')) ? null : 'skema tidak ketat';
    case 'generativelanguage.googleapis.com':
      if (ambil('generationConfig', 'responseMimeType') !== 'application/json') return 'bukan json';
      return ambil('generationConfig', 'responseJsonSchema') ? null : 'tanpa skema';
    case 'openrouter.ai':
      if (ambil('provider', 'require_parameters') !== true) return 'require_parameters wajib';
      return ambil('response_format', 'type') === 'json_schema' ? null : 'tanpa skema';
    default:
      // DeepSeek dan GLM hanya mengenal json_object, jadi skemanya harus ada di pesan.
      if (ambil('response_format', 'type') !== 'json_object') return 'hanya json_object';
      return /json/i.test(teks) && teks.includes('nama_tampil') ? null : 'skema tidak di pesan';
  }
}

function badanGalat(host: string, status: number, jenis: Skenario, bocor: string): Json {
  const pesan = `Ditolak: ${bocor}`;
  switch (PROTOKOL[host]) {
    case 'anthropic': {
      const type = {
        401: 'authentication_error',
        402: 'billing_error',
        403: 'permission_error',
        429: 'rate_limit_error',
      }[status];
      return {
        type: 'error',
        error: { type: type ?? 'api_error', message: pesan },
        request_id: 'req_1',
      };
    }
    case 'openai': {
      const code = { 401: 'invalid_api_key', 403: 'unsupported_country_region_territory' }[status];
      const kuota = jenis === 'saldo_habis' ? 'credit_balance_exhausted' : 'rate_limit_exceeded';
      return {
        error: {
          message: pesan,
          type: jenis === 'saldo_habis' ? 'insufficient_quota' : 'invalid_request_error',
          param: null,
          code: code ?? (status === 429 ? kuota : null),
        },
      };
    }
    case 'gemini':
      return {
        error: {
          code: status,
          message: pesan,
          status:
            { 400: 'INVALID_ARGUMENT', 403: 'PERMISSION_DENIED', 429: 'RESOURCE_EXHAUSTED' }[
              status
            ] ?? 'INTERNAL',
          details:
            jenis === 'key_salah'
              ? [
                  {
                    '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
                    reason: 'API_KEY_INVALID',
                    domain: 'googleapis.com',
                  },
                ]
              : [],
        },
      };
    default:
      if (host === 'openrouter.ai') return { error: { code: status, message: pesan } };
      if (host === 'api.deepseek.com') {
        return {
          error: { message: pesan, type: 'error', param: null, code: 'invalid_request_error' },
        };
      }
      return {
        error: {
          code: jenis === 'saldo_habis' ? '1113' : ({ 401: '1000', 429: '1302' }[status] ?? '1234'),
          message: pesan,
        },
      };
  }
}

function statusGalat(host: string, jenis: Skenario): number | null {
  if (jenis === 'key_salah') return PROTOKOL[host] === 'gemini' ? 400 : 401;
  if (jenis === 'akses_ditolak') return 403;
  if (jenis === 'kena_batas') return 429;
  if (jenis === 'galat_500') return 500;
  if (jenis === 'saldo_habis') {
    return host === 'api.openai.com' || host === 'api.z.ai' || host === 'open.bigmodel.cn'
      ? 429
      : 402;
  }
  return null;
}

function badanBaik(host: string, model: string, teks: string, selesai: Selesai): Json {
  const { masuk, keluar } = TOKEN_TIRUAN;
  switch (PROTOKOL[host]) {
    case 'anthropic':
      return {
        id: 'msg_1',
        type: 'message',
        role: 'assistant',
        model,
        content: [
          { type: 'thinking', thinking: '', signature: 'c2ln' },
          { type: 'text', text: teks },
        ],
        stop_reason: selesai === 'stop' ? 'end_turn' : 'max_tokens',
        stop_sequence: null,
        usage: { input_tokens: masuk, output_tokens: keluar },
      };
    case 'openai':
      return {
        id: 'resp_1',
        object: 'response',
        created_at: 1_797_000_000,
        status: selesai === 'stop' ? 'completed' : 'incomplete',
        error: null,
        incomplete_details: selesai === 'stop' ? null : { reason: 'max_output_tokens' },
        model,
        output: [
          { type: 'reasoning', id: 'rs_1', summary: [] },
          {
            type: 'message',
            id: 'msg_1',
            status: 'completed',
            role: 'assistant',
            content: [{ type: 'output_text', text: teks, annotations: [] }],
          },
        ],
        usage: {
          input_tokens: masuk,
          input_tokens_details: { cached_tokens: 0 },
          output_tokens: keluar,
          output_tokens_details: { reasoning_tokens: 10 },
          total_tokens: masuk + keluar,
        },
      };
    case 'gemini':
      return {
        candidates: [
          {
            content: { role: 'model', parts: [{ text: teks }] },
            finishReason: selesai === 'stop' ? 'STOP' : 'MAX_TOKENS',
            index: 0,
          },
        ],
        usageMetadata: {
          promptTokenCount: masuk,
          candidatesTokenCount: keluar,
          totalTokenCount: masuk + keluar,
        },
        modelVersion: model,
        responseId: 'r1',
      };
    default:
      return {
        id: 'chatcmpl-1',
        object: 'chat.completion',
        created: 1_797_000_000,
        model,
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: teks, reasoning_content: 'dipikirkan' },
            finish_reason: selesai,
          },
        ],
        usage: { prompt_tokens: masuk, completion_tokens: keluar, total_tokens: masuk + keluar },
      };
  }
}

const JAWABAN_TEKS: Partial<Record<Skenario, string>> = {
  bukan_json: 'Tentu, ini hasilnya: kolom Tgl adalah tanggal.',
  salah_skema: JSON.stringify({ kolom: [{ nama: 'Tgl', tipe: 'DROP TABLE', peran: 'waktu' }] }),
  // DeepSeek mengganti jawaban yang bukan JSON dengan spasi.
  kosong: '    ',
  terpotong: '{"kolom":[{"nama":"Tg',
};

export type ServerTiruan = { port: number; tercatat: Tercatat[]; tutup: () => Promise<void> };

/** Alamat masuk: `/{host asli}{jalur asli}`, dengan skenario di header `x-skenario`. */
export function jalankanServerTiruan(hostname = '127.0.0.1', port = 0): ServerTiruan {
  const tercatat: Tercatat[] = [];
  const berhenti = new AbortController();
  const server = Deno.serve(
    { hostname, port, signal: berhenti.signal, onListen: () => {} },
    async (req) => {
      const [, host = '', ...sisa] = new URL(req.url).pathname.split('/');
      const jalur = `/${sisa.join('/')}`;
      const skenario = (req.headers.get('x-skenario') ?? 'baik') as Skenario;
      const teks = await req.text();
      const protokol = PROTOKOL[host];
      if (req.method !== 'POST' || !protokol || !JALUR[host]?.test(jalur)) {
        return Response.json({ error: { message: 'alamat salah' } }, { status: 404 });
      }
      const badan = JSON.parse(teks) as Json;
      tercatat.push({ host, jalur, header: req.headers, badan, teks });

      const key = ambilKey(protokol, req.headers);
      if (!key) return Response.json({ error: { message: 'tanpa key' } }, { status: 404 });
      const salah = bentukSalah(host, badan, teks);
      if (salah) return Response.json({ error: { message: salah } }, { status: 422 });

      const status = statusGalat(host, skenario);
      if (status) {
        return Response.json(badanGalat(host, status, skenario, `${key} ${teks}`), {
          status,
          headers: { 'x-pantulan-key': key, 'retry-after': '30' },
        });
      }
      if (skenario === 'badan_html') {
        return new Response(`<html>502 ${key}</html>`, {
          headers: { 'content-type': 'text/html' },
        });
      }
      if (skenario === 'redirect') {
        return new Response(null, {
          status: 307,
          headers: { location: 'http://169.254.169.254/latest/meta-data/' },
        });
      }

      const ulang = tercatat.filter((t) => t.host === host).length > 1;
      const jawaban =
        skenario === 'salah_lalu_baik' && !ulang
          ? 'belum JSON'
          : (JAWABAN_TEKS[skenario] ?? JSON.stringify(JAWABAN_BAIK));
      const model = String(badan.model ?? jalur.match(/models\/([\w.-]+):/)?.[1]);
      const selesai = skenario === 'terpotong' ? 'length' : 'stop';
      const isi = JSON.stringify(badanBaik(host, model, jawaban, selesai));

      if (skenario === 'lambat') await jeda(req.signal);
      if (skenario === 'badan_lambat') {
        const separuh = new TextEncoder().encode(isi.slice(0, 20));
        const aliran = new ReadableStream({
          async start(c) {
            c.enqueue(separuh);
            await jeda(req.signal);
            c.close();
          },
        });
        return new Response(aliran, { headers: { 'content-type': 'application/json' } });
      }
      return new Response(isi, { headers: { 'content-type': 'application/json' } });
    },
  );
  return {
    port: server.addr.port,
    tercatat,
    tutup: async () => {
      berhenti.abort();
      await server.finished;
    },
  };
}

function jeda(sinyal: AbortSignal, ms = 5_000): Promise<void> {
  return new Promise((selesai) => {
    const id = setTimeout(selesai, ms);
    sinyal.addEventListener('abort', () => {
      clearTimeout(id);
      selesai();
    });
  });
}

/** Dipasang sebagai `fetchDasar`, jadi penjaga alamat sudah memeriksa alamat aslinya. */
export function fetchKeTiruan(asal: string, skenario: Skenario): FetchDasar {
  return (alamat, init) => {
    const url = new URL(alamat);
    const header = new Headers(init.headers);
    header.set('x-skenario', skenario);
    return fetch(`${asal}/${url.hostname}${url.pathname}${url.search}`, {
      ...init,
      headers: header,
    });
  };
}
