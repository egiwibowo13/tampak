import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tampakDataPlugin } from '@tampak/data/vite';
import { defineConfig, type Plugin } from 'vite';

/** Received by the small server in engine.spec.ts. */
export const OTHER_ORIGIN = 'http://localhost:8789';

const root = join(import.meta.dirname, 'page');
const dist = join(import.meta.dirname, 'dist');

/**
 * - Adds `report-uri` to the app's CSP. What gets blocked stays the same, but violations in all
 *   workers become visible in Chromium and Firefox. WebKit reports nothing from workers.
 * - Copies the page to /no-wasm/ with the same CSP except 'wasm-unsafe-eval', to prove that the
 *   CSP really applies and that this test can fail.
 * - Copies the page to /no-csp/, so it is visible which requests would leave if the CSP did not
 *   block them.
 * - Copies the page to /no-worker/ without the DuckDB worker script. Playwright cannot intercept
 *   that script because it is loaded from another worker.
 */
function prepareBrowserTests(): Plugin {
  return {
    name: 'browser-tests:prepare',
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        // Vite empties dist first, so all these copies are always fresh.
        for (const name of ['no-wasm', 'no-csp', 'no-worker']) {
          await cp(join(dist, 'index.html'), join(dist, name, 'index.html'));
          await cp(join(dist, 'assets'), join(dist, name, 'assets'), { recursive: true });
        }
        const assetsDir = join(dist, 'no-worker/assets');
        for (const file of await readdir(assetsDir)) {
          if (file.startsWith('duckdb-browser-eh')) await rm(join(assetsDir, file));
        }

        const file = join(dist, '_headers');
        const header = await readFile(file, 'utf8');
        const original = header.match(/Content-Security-Policy: .*/)?.[0] ?? '';
        const csp = `${original}; report-uri ${OTHER_ORIGIN}`;
        const withoutWasm = csp.replace(" 'wasm-unsafe-eval'", '');
        if (withoutWasm === csp) throw new Error("'wasm-unsafe-eval' not found in CSP");
        await writeFile(
          file,
          `${header.replace(original, csp)}\n/no-wasm/*\n  ! Content-Security-Policy\n  ${withoutWasm}\n` +
            '/no-csp/*\n  ! Content-Security-Policy\n',
        );
      },
    },
  };
}

export default defineConfig({
  root,
  base: './',
  cacheDir: join(import.meta.dirname, '../node_modules/.vite-browser-tests'),
  // _headers and the assets under test belong to the app, they are not fakes.
  publicDir: join(import.meta.dirname, '../../../apps/web/public'),
  build: { outDir: dist, emptyOutDir: true },
  worker: { format: 'es' },
  plugins: [tampakDataPlugin(), prepareBrowserTests()],
});
