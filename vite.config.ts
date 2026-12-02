import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: { host: '0.0.0.0', port: 3000, strictPort: true },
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
