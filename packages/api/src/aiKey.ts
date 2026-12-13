import type { TampakClient } from './client.ts';
import { invokeFunction } from './functions.ts';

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

const call = (
  client: TampakClient,
  method: 'GET' | 'POST' | 'DELETE',
  body?: Record<string, string>,
) => invokeFunction<AiKeyStatus>(client, 'ai-key', method, body);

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
