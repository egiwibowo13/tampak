import { defineConfig } from 'vitest/config';

// Tests that need a DOM put `// @vitest-environment jsdom` on their first line.
export default defineConfig({
  test: {
    include: ['{packages,apps}/*/{src,tests}/**/*.test.{ts,tsx}', 'fixtures/**/*.test.ts'],
    environment: 'node',
  },
});
