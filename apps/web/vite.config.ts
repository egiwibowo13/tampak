import tailwindcss from '@tailwindcss/vite';
import { tampakData } from '@tampak/data/vite';
import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [
    tanstackRouter({ target: 'react', autoCodeSplitting: true }),
    react(),
    tailwindcss(),
    tampakData(),
  ],
  worker: { format: 'es' },
});
