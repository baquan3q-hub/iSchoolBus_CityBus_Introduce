import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  base: './',
  server: { port: 5174 },
  build: {
    chunkSizeWarningLimit: 1400,
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        index: resolve(import.meta.dirname, 'index.html'),
        display: resolve(import.meta.dirname, 'display.html'),
        control: resolve(import.meta.dirname, 'control.html'),
      },
    },
  },
});
