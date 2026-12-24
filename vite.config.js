import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

export default defineConfig(({ mode }) => ({
  plugins: [react(), mode === 'preview' && viteSingleFile()],
  resolve: { alias: { '@core': fileURLToPath(new URL('./functions/core', import.meta.url)) } },
  build: { outDir: mode === 'preview' ? 'preview' : 'dist', sourcemap: false, chunkSizeWarningLimit: 1200 },
}));
