import { APICallError, NoObjectGeneratedError, NoOutputGeneratedError } from 'ai';
import { AppError, type ErrorCode } from '../../../packages/core/src/contracts/errors.ts';
import { PROVIDER_NAMES, type Provider } from './providers.ts';
import { AddressRejected } from './safe-fetch.ts';

export type AiFailureReason =
  | 'key_rejected'
  | 'access_denied'
  | 'balance_exhausted'
  | 'rate_limited'
  | 'timeout'
  | 'address_rejected'
  | 'invalid_response'
  | 'other';

/** The only part of an AI error that may be logged. */
export type AiErrorDetail = { provider: Provider; reason: AiFailureReason; status: number | null };

const CODES: Record<AiFailureReason, ErrorCode> = {
  key_rejected: 'key_rejected',
  access_denied: 'provider_failed',
  balance_exhausted: 'provider_failed',
  rate_limited: 'provider_failed',
  timeout: 'provider_failed',
  address_rejected: 'provider_failed',
  invalid_response: 'invalid_ai_response',
  other: 'provider_failed',
};

// User facing text, so it stays in Indonesian.
const MESSAGES: Record<AiFailureReason, (name: string) => string> = {
  key_rejected: (n) => `${n} menolak API key ini. Periksa key di situs ${n}, lalu tempel ulang.`,
  access_denied: (n) => `${n} menolak permintaan ini. Periksa pengaturan akunmu di situs ${n}.`,
  balance_exhausted: (n) =>
    `Saldo atau kuota akun ${n} habis. Periksa di situs ${n}, lalu coba lagi.`,
  rate_limited: (n) => `${n} sedang membatasi permintaan. Tunggu satu menit, lalu coba lagi.`,
  timeout: (n) => `${n} terlalu lama menjawab. Coba lagi sebentar lagi.`,
  address_rejected: (n) => `${n} tidak bisa dihubungi. Coba lagi sebentar lagi.`,
  invalid_response: (n) => `Jawaban dari ${n} tidak bisa dibaca. Coba lagi.`,
  other: (n) => `${n} sedang bermasalah. Coba lagi sebentar lagi.`,
};

/**
 * SDK errors carry headers, the request body, and the raw response. This class deliberately keeps
 * no `cause`, so the original error is not logged with it.
 */
export class AiError extends AppError {
  readonly detail: AiErrorDetail;

  constructor(detail: AiErrorDetail) {
    super(CODES[detail.reason], MESSAGES[detail.reason](PROVIDER_NAMES[detail.provider]));
    this.detail = detail;
  }
}

/** Balance exhausted codes that arrive with status 429, the same status as a rate limit. */
const OPENAI_BALANCE_CODES = new Set([
  'insufficient_quota',
  'credit_balance_exhausted',
  'organization_spend_limit_exceeded',
  'project_spend_limit_exceeded',
  'api_key_spend_limit_exceeded',
  'organization_usage_limit_exceeded',
]);
const GLM_BALANCE_CODES = new Set([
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

function readBody(text: string | undefined): { code: string; reasons: string[] } {
  try {
    const error = JSON.parse(text ?? '')?.error;
    const details: unknown[] = Array.isArray(error?.details) ? error.details : [];
    return {
      code: String(error?.code ?? ''),
      reasons: details.map((d) => String((d as { reason?: unknown } | null)?.reason ?? '')),
    };
  } catch {
    return { code: '', reasons: [] };
  }
}

function reasonFromStatus(provider: Provider, e: APICallError): AiFailureReason {
  const { code, reasons } = readBody(e.responseBody);
  const glm = provider === 'glm_global' || provider === 'glm_china';

  switch (e.statusCode) {
    case 401:
      return 'key_rejected';
    case 400:
      // `generateContent` answers 400 for a wrong key, not 401.
      return provider === 'gemini' && reasons.includes('API_KEY_INVALID')
        ? 'key_rejected'
        : 'other';
    case 402:
      return 'balance_exhausted';
    case 403:
      // At OpenAI this means region, at OpenRouter it means moderation. Neither is the key's fault.
      return provider === 'anthropic' || provider === 'gemini' ? 'key_rejected' : 'access_denied';
    case 429:
      if (provider === 'openai' && OPENAI_BALANCE_CODES.has(code)) return 'balance_exhausted';
      if (glm && GLM_BALANCE_CODES.has(code)) return 'balance_exhausted';
      return 'rate_limited';
    default:
      return 'other';
  }
}

export function toAiError(e: unknown, provider: Provider): AiError {
  if (e instanceof AiError) return e;
  if (e instanceof AddressRejected) {
    return new AiError({ provider, reason: 'address_rejected', status: null });
  }
  if (NoObjectGeneratedError.isInstance(e) || NoOutputGeneratedError.isInstance(e)) {
    return new AiError({ provider, reason: 'invalid_response', status: null });
  }
  if (APICallError.isInstance(e)) {
    const status = e.statusCode ?? null;
    return new AiError({ provider, reason: reasonFromStatus(provider, e), status });
  }
  return new AiError({ provider, reason: 'other', status: null });
}
