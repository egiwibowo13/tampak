import { AppError, errorBodySchema } from '@tampak/core';
import type { TampakClient } from './client.ts';
import { appError } from './errors.ts';

/** The same list as in `supabase/functions/_shared/providers.ts`. */
export type AiProvider =
  | 'anthropic'
  | 'openai'
  | 'gemini'
  | 'deepseek'
  | 'glm_global'
  | 'glm_china'
  | 'openrouter';

export type AiKeyStatus =
  | { connected: false }
  | { connected: true; provider: AiProvider; last_four: string; updated_at: string };

async function call(
  client: TampakClient,
  method: 'GET' | 'POST' | 'DELETE',
  body?: Record<string, string>,
): Promise<AiKeyStatus> {
  const { data, error } = await client.functions.invoke<AiKeyStatus>('ai-key', {
    method,
    ...(body ? { body } : {}),
  });
  if (error) {
    if (error.name === 'FunctionsFetchError') throw appError('network');
    // `context` is the response. Our functions answer `{ code, message }`.
    const response = (error as { context?: unknown }).context;
    const parsed = errorBodySchema.safeParse(
      response instanceof Response ? await response.json().catch(() => null) : null,
    );
    if (parsed.success) throw new AppError(parsed.data.code, parsed.data.message);
    throw appError('unknown');
  }
  if (!data) throw appError('unknown');
  return data;
}

export function getAiKeyStatus(client: TampakClient): Promise<AiKeyStatus> {
  return call(client, 'GET');
}

/** Tests the key with the provider, then stores it. `provider` is needed when the key is ambiguous. */
export function saveAiKey(
  client: TampakClient,
  apiKey: string,
  provider?: AiProvider,
): Promise<AiKeyStatus> {
  return call(client, 'POST', { api_key: apiKey, ...(provider ? { provider } : {}) });
}

export function deleteAiKey(client: TampakClient): Promise<AiKeyStatus> {
  return call(client, 'DELETE');
}
