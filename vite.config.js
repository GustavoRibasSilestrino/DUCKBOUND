import { defineConfig } from 'vite';
export default defineConfig({ build: { target: 'es2022', chunkSizeWarningLimit: 1200, assetsInlineLimit: 2048 }, server: { port: 5190, strictPort: true } });
