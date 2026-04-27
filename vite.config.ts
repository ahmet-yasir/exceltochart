import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // jsPDF imports html2canvas + dompurify unconditionally for its
      // `doc.html()` plugin. We never call that path — chart export uses
      // ECharts.getDataURL + addImage — and html2canvas is forbidden by
      // the brief (§14). Aliasing to a stub eliminates ~200 kB of dead
      // code and makes any accidental `doc.html()` call throw loudly.
      'html2canvas': fileURLToPath(
        new URL('./src/lib/html2canvas-stub.ts', import.meta.url),
      ),
      'dompurify': fileURLToPath(
        new URL('./src/lib/html2canvas-stub.ts', import.meta.url),
      ),
    },
  },
  worker: {
    format: 'es',
  },
  optimizeDeps: {
    exclude: ['@duckdb/duckdb-wasm'],
  },
  build: {
    target: 'es2022',
    sourcemap: true,
  },
});