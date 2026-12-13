import { createAnthropic } from '@ai-sdk/anthropic';
import { createGoogle } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import type { LanguageModel } from 'ai';
import { z } from 'zod';
import { AppError } from '../../../packages/core/src/contracts/errors.ts';
import modelList from './models.json' with { type: 'json' };
import { type BaseFetch, createSafeFetch, readAllowedHosts } from './safe-fetch.ts';

/** Z.ai (global) and BigModel (China) keys cannot be used on each other, so they count as two. */
export const providerSchema = z.enum([
  'anthropic',
  'openai',
  'gemini',
  'deepseek',
  'glm_global',
  'glm_china',
  'openrouter',
]);
export type Provider = z.infer<typeof providerSchema>;

/**
 * Addresses are always written here and always passed to the SDK. If empty, the SDK reads
 * `OPENAI_BASE_URL` or `ANTHROPIC_BASE_URL` from the environment.
 */
const BASE_URLS: Record<Provider, string> = {
  anthropic: 'https://api.anthropic.com/v1',
  openai: 'https://api.openai.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  deepseek: 'https://api.deepseek.com',
  glm_global: 'https://api.z.ai/api/paas/v4',
  glm_china: 'https://open.bigmodel.cn/api/paas/v4',
  openrouter: 'https://openrouter.ai/api/v1',
};

export const MODELS: Record<Provider, { fast: string; strong: string }> = modelList;

export const PROVIDER_NAMES: Record<Provider, string> = {
  anthropic: 'Anthropic',
  openai: 'OpenAI',
  gemini: 'Google Gemini',
  deepseek: 'DeepSeek',
  glm_global: 'Z.ai',
  glm_china: 'BigModel',
  openrouter: 'OpenRouter',
};

/** Characters that are safe in an HTTP header. Length is capped because the value comes from the browser. */
const apiKeySchema = z
  .string()
  .trim()
  .regex(/^[\x21-\x7e]{8,512}$/);

/**
 * One result means certain, more than one means the user must choose (K3), and none means the
 * format is unknown. Never try the key on every result.
 */
export function guessProvider(apiKey: string): Provider[] {
  const key = apiKey.trim();
  if (key.startsWith('sk-ant-')) return ['anthropic'];
  if (key.startsWith('sk-or-')) return ['openrouter'];
  if (key.startsWith('sk-proj-')) return ['openai'];
  if (key.startsWith('AIza')) return ['gemini'];
  if (key.startsWith('sk-')) return ['openai', 'deepseek'];
  return [];
}

type ProviderOptions = Record<
  string,
  Record<string, string | boolean | Record<string, string | boolean>>
>;

export type ReadyModel = {
  provider: Provider;
  model: Exclude<LanguageModel, string>;
  providerOptions: ProviderOptions;
  /** The provider only has `json_object` mode, so the schema must be written in the instructions. */
  schemaInInstructions: boolean;
};

export type ModelChoice = {
  provider: Provider;
  apiKey: string;
  /** A model id is never accepted from outside. At Gemini the id becomes part of the address. */
  tier?: 'fast' | 'strong';
};

/** A key that clearly belongs to another provider is rejected here, so it is never sent there. */
function checkKey({ provider, apiKey }: ModelChoice): string {
  const name = PROVIDER_NAMES[provider];
  const key = apiKeySchema.safeParse(apiKey);
  if (!key.success) {
    throw new AppError(
      'key_rejected',
      `API key ini tidak lengkap. Salin lagi dari situs ${name}, lalu tempel ulang.`,
    );
  }
  const guesses = guessProvider(key.data);
  if (guesses.length > 0 && !guesses.includes(provider)) {
    throw new AppError(
      'key_rejected',
      `API key ini bukan milik ${name}. Pilih penyedia yang sesuai, lalu coba lagi.`,
    );
  }
  return key.data;
}

/** `baseFetch` is for tests only. The address is still checked before that function is called. */
export function createModel(choice: ModelChoice, baseFetch?: BaseFetch): ReadyModel {
  const { provider } = choice;
  const modelId = MODELS[provider][choice.tier ?? 'fast'];
  const common = {
    apiKey: checkKey(choice),
    baseURL: BASE_URLS[provider],
    fetch: createSafeFetch(readAllowedHosts(Deno.env.get('AI_ALLOWED_HOSTS')), baseFetch),
  };

  switch (provider) {
    case 'anthropic':
      return {
        provider,
        model: createAnthropic(common)(modelId),
        providerOptions: {},
        schemaInInstructions: false,
      };
    case 'openai':
      return {
        provider,
        model: createOpenAI(common)(modelId),
        // The Responses API stores request content in the OpenAI account by default.
        providerOptions: { openai: { store: false } },
        schemaInInstructions: false,
      };
    case 'gemini':
      return {
        provider,
        model: createGoogle(common)(modelId),
        providerOptions: {},
        schemaInInstructions: false,
      };
    case 'openrouter':
      return {
        provider,
        model: createOpenAICompatible({
          ...common,
          name: provider,
          supportsStructuredOutputs: true,
        })(modelId),
        // Without `require_parameters` OpenRouter may pick an endpoint that ignores the schema.
        // `data_collection` keeps business data away from providers that store or train on it (plan K28).
        // Set here so that the key test and every feature use the same rule.
        providerOptions: {
          openrouter: { provider: { require_parameters: true, data_collection: 'deny' } },
        },
        schemaInInstructions: false,
      };
    case 'deepseek':
    case 'glm_global':
    case 'glm_china':
      return {
        provider,
        model: createOpenAICompatible({ ...common, name: provider })(modelId),
        providerOptions: {},
        schemaInInstructions: true,
      };
  }
}
