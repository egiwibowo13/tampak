import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, relative, resolve, sep } from 'node:path';
import type { Plugin } from 'vite';

/** Writes `dist/sw.js` with the list of the files of this build. */
export function serviceWorkerPlugin(): Plugin {
  let distDir = '';
  let written = false;
  return {
    name: 'tampak:service-worker',
    apply: 'build',
    configResolved(config) {
      distDir = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      written = true;
    },
    closeBundle: {
      order: 'post',
      sequential: true,
      async handler() {
        if (!written) return; // The build already failed earlier.
        const files = (await readdir(distDir, { recursive: true, withFileTypes: true }))
          .filter((e) => e.isFile())
          .map((e) => `/${relative(distDir, join(e.parentPath, e.name)).split(sep).join('/')}`)
          .sort();
        const engine = files.filter((f) => f.startsWith('/duckdb'));
        const app = [
          '/',
          ...files.filter(
            (f) => !engine.includes(f) && !['/index.html', '/_headers', '/sw.js'].includes(f),
          ),
        ];
        const template = await readFile(new URL('./sw.js', import.meta.url), 'utf8');
        const version = createHash('sha256')
          .update(template)
          .update(JSON.stringify([app, engine]))
          .update(await readFile(join(distDir, 'index.html')))
          .digest('hex')
          .slice(0, 16);
        await writeFile(
          join(distDir, 'sw.js'),
          template
            .replace("'__VERSION__'", JSON.stringify(version))
            .replace('__FILES__', JSON.stringify(app))
            .replace('__ENGINE_FILES__', JSON.stringify(engine)),
        );
      },
    },
  };
}
