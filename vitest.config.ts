import { defineConfig } from 'vitest/config';

// Tes yang butuh DOM menulis `// @vitest-environment jsdom` di baris pertama filenya.
export default defineConfig({
  test: {
    include: ['{packages,apps}/*/{src,tests}/**/*.test.{ts,tsx}', 'fixtures/**/*.test.ts'],
    environment: 'node',
  },
});
