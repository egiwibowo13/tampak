import { cp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tampakData } from '@tampak/data/vite';
import { defineConfig, type Plugin } from 'vite';

/** Diterima oleh server kecil di mesin.spec.ts. */
export const ORIGIN_LAIN = 'http://localhost:8789';

const root = join(import.meta.dirname, 'halaman');
const dist = join(import.meta.dirname, 'dist');

/**
 * - Menambah `report-uri` ke CSP aplikasi. Yang diblokir tetap sama, tetapi pelanggaran di semua
 *   worker jadi terlihat di Chromium dan Firefox. WebKit tidak melaporkan apa pun dari worker.
 * - Menyalin halaman ke /tanpa-wasm/ dengan CSP yang sama kecuali 'wasm-unsafe-eval', untuk
 *   membuktikan bahwa CSP benar benar berlaku dan tes ini bisa gagal.
 * - Menyalin halaman ke /tanpa-csp/, supaya terlihat permintaan apa yang akan keluar jika CSP tidak
 *   menahannya.
 * - Menyalin halaman ke /tanpa-pekerja/ tanpa skrip worker DuckDB. Playwright tidak bisa mencegat
 *   skrip itu karena dimuat dari worker lain.
 */
function siapkanUji(): Plugin {
  return {
    name: 'uji:siapkan',
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        // Vite mengosongkan dist lebih dulu, jadi semua salinan ini selalu baru.
        for (const nama of ['tanpa-wasm', 'tanpa-csp', 'tanpa-pekerja']) {
          await cp(join(dist, 'index.html'), join(dist, nama, 'index.html'));
          await cp(join(dist, 'assets'), join(dist, nama, 'assets'), { recursive: true });
        }
        const aset = join(dist, 'tanpa-pekerja/assets');
        for (const file of await readdir(aset)) {
          if (file.startsWith('duckdb-browser-eh')) await rm(join(aset, file));
        }

        const berkas = join(dist, '_headers');
        const header = await readFile(berkas, 'utf8');
        const asli = header.match(/Content-Security-Policy: .*/)?.[0] ?? '';
        const csp = `${asli}; report-uri ${ORIGIN_LAIN}`;
        const tanpaWasm = csp.replace(" 'wasm-unsafe-eval'", '');
        if (tanpaWasm === csp) throw new Error("'wasm-unsafe-eval' tidak ada di CSP");
        await writeFile(
          berkas,
          `${header.replace(asli, csp)}\n/tanpa-wasm/*\n  ! Content-Security-Policy\n  ${tanpaWasm}\n` +
            '/tanpa-csp/*\n  ! Content-Security-Policy\n',
        );
      },
    },
  };
}

export default defineConfig({
  root,
  base: './',
  cacheDir: join(import.meta.dirname, '../node_modules/.vite-uji'),
  // _headers dan aset yang diuji adalah milik aplikasi, bukan tiruan.
  publicDir: join(import.meta.dirname, '../../../apps/web/public'),
  build: { outDir: dist, emptyOutDir: true },
  worker: { format: 'es' },
  plugins: [tampakData(), siapkanUji()],
});
