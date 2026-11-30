import { defineConfig } from 'vite';
// base './' para que funcione en GitHub Pages (usuario.github.io/repositorio/) y en local
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 1200 },
  server: { host: true, port: 5173 },
});
