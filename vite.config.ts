import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Relative asset paths, so the same build runs from a folder of its own, from a
  // static host's subpath (a GitHub Pages project site is /<repo>/) and from the
  // desktop build without being rebuilt for each.
  base: './',
  // The port lives in package.json's dev script alone, so there is one place
  // to change it and the CLI never gets the same flag twice.
  server: { host: '0.0.0.0', strictPort: true },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        // The two PDF engines are big and change rarely, so they keep their own
        // chunks: a browser caches them while the studio's own code is rebuilt.
        manualChunks: { pdfjs: ['pdfjs-dist'], 'pdf-lib': ['pdf-lib', '@cantoo/pdf-lib'] },
      },
    },
  },
});
