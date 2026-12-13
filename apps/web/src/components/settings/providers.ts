import type { AiProvider } from '@tampak/api';

/** Names shown to the user. "Lainnya" from the design is OpenRouter only (K19). */
export const PROVIDERS: Record<AiProvider, { name: string; keyPage: string }> = {
  anthropic: { name: 'Anthropic (Claude)', keyPage: 'https://console.anthropic.com/settings/keys' },
  openai: { name: 'OpenAI', keyPage: 'https://platform.openai.com/api-keys' },
  gemini: { name: 'Google Gemini', keyPage: 'https://aistudio.google.com/apikey' },
  deepseek: { name: 'DeepSeek', keyPage: 'https://platform.deepseek.com/api_keys' },
  glm_global: { name: 'Z.ai (GLM)', keyPage: 'https://z.ai/manage-apikey/apikey-list' },
  glm_china: {
    name: 'BigModel (GLM, Tiongkok)',
    keyPage: 'https://open.bigmodel.cn/usercenter/apikeys',
  },
  openrouter: { name: 'OpenRouter', keyPage: 'https://openrouter.ai/keys' },
};

/** What to know about a provider before sending it data (plan 2.2 number 22, K28). */
export const PROVIDER_NOTES: Partial<Record<AiProvider, string>> = {
  gemini:
    'Di paket gratis Google Gemini, Google bisa memakai data yang dikirim untuk memperbaiki produknya. Jangan pakai paket gratis untuk data yang sensitif.',
  openrouter:
    'Lewat OpenRouter, Tampak hanya mengizinkan penyedia model yang menyatakan tidak mengumpulkan data.',
};
