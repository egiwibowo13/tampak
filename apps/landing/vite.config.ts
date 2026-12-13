import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin } from 'vite';

const REPO_BLOCK = /<!--repo-->([\s\S]*?)<!--\/repo-->/g;

/**
 * The pages are plain HTML without any script, so the addresses are filled in at build time.
 * VITE_APP_URL is where the app runs. VITE_REPO_URL is the public repository; while it is empty,
 * everything that points to it is left out.
 */
function addresses(appUrl: string, demoUrl: string, repoUrl: string): Plugin {
  return {
    name: 'tampak-landing-addresses',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) =>
        html
          .replace(REPO_BLOCK, (_, inner: string) => (repoUrl ? inner : ''))
          .replaceAll('__REPO_URL__', repoUrl)
          .replaceAll('__APP_URL__', appUrl)
          .replaceAll('__DEMO_URL__', demoUrl),
    },
  };
}

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, import.meta.dirname);
  const appUrl = env.VITE_APP_URL || (command === 'serve' ? 'http://localhost:5173' : '/masuk');
  // The demo is a page of the app.
  const base = env.VITE_APP_URL || (command === 'serve' ? appUrl : '');
  const demoUrl = `${base.replace(/\/$/, '')}/demo`;
  return {
    plugins: [tailwindcss(), addresses(appUrl, demoUrl, env.VITE_REPO_URL ?? '')],
    build: { rolldownOptions: { input: ['index.html', 'privasi/index.html'] } },
  };
});
