import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath, URL } from 'node:url';

// https://vite.dev/config/
// Production deploy is on the custom domain
// exceltochart.ahmetyasirkulaksiz.com.tr (configured via public/CNAME),
// so assets resolve from `/`. Override with VITE_BASE if you ever
// deploy to a project subpath like `<user>.github.io/<repo>/`.
const repoBase = process.env.VITE_BASE ?? '/';

export default defineConfig(({ command }) => ({
  base: command === 'build' ? repoBase : '/',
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
    rollupOptions: {
      output: {
        // Split heavy vendor chunks so the main bundle stays small and the
        // browser can parallelise downloads / cache them across deploys.
        // Chunks small enough to gzip < 200 kB each.
        manualChunks(id: string): string | undefined {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('echarts') || id.includes('zrender'))
            return 'vendor-echarts';
          if (id.includes('@tanstack/'))
            return 'vendor-tanstack';
          if (id.includes('react-grid-layout') || id.includes('react-resizable'))
            return 'vendor-rgl';
          if (
            id.includes('/react/') ||
            id.includes('/react-dom/') ||
            id.includes('react-i18next') ||
            id.includes('/i18next/') ||
            id.includes('scheduler')
          )
            return 'vendor-react';
          if (id.includes('dexie')) return 'vendor-dexie';
          if (id.includes('comlink')) return 'vendor-comlink';
          // Everything else stays in the main chunk.
          return undefined;
        },
      },
    },
  },
}));