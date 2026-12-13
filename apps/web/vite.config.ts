import { readFileSync } from 'node:fs';
import tailwindcss from '@tailwindcss/vite';
import { fillHeaders, tampakDataPlugin } from '@tampak/data/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { serviceWorkerPlugin } from './pwa/vite.ts';

/** `vite preview` sends the same CSP as production, so the end to end tests run under it. */
function previewCsp(mode: string): Record<string, string> {
  const headers = readFileSync(new URL('./public/_headers', import.meta.url), 'utf8');
  const filled = fillHeaders(headers, loadEnv(mode, import.meta.dirname).VITE_SUPABASE_URL);
  const csp = /^\s*Content-Security-Policy: (.+)$/m.exec(filled)?.[1];
  if (!csp) throw new Error('Content-Security-Policy not found in _headers');
  return { 'Content-Security-Policy': csp };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    tampakDataPlugin(),
    serviceWorkerPlugin(),
  ],
  worker: { format: 'es' },
  preview: { headers: previewCsp(mode) },
}));
