# exceltocharts

> Privacy-first, browser-only Business Intelligence dashboard. Excel ve CSV dosyalarınızı sürükle-bırak yükleyin, sıfır kod ile interaktif paneller oluşturun. **Verileriniz tarayıcınızdan asla çıkmaz.**

🌐 **Canlı demo:** https://&lt;your-username&gt;.github.io/exceltochart/

[Türkçe](#türkçe) · [English](#english)

---

## Türkçe

### Neden bu proje?

Geleneksel BI araçları (Tableau, Power BI vb.) verileri buluta yüklemenizi zorunlu kılar. **exceltocharts** tüm hesaplamayı tarayıcı içinde DuckDB-WASM ile yapar — dosyalarınız hiçbir sunucuya gönderilmez, ağ çağrısı yapılmaz, telemetri toplamaz.

### Özellikler

- **Sıfır ağ çağrısı** — yüklemeden sonra tüm işlemler offline çalışır
- **DuckDB-WASM** ile milyon satırlık dosyaları tarayıcıda işleme
- **5 widget türü**: KPI kartı, bar, çizgi, pasta grafik, karşılaştırma tablosu
- **Karşılaştırma modu**: A vs B dönem analizi, delta KPI'lar, yan yana grafikler
- **Sabit (pinned) filtreler**: sütun-bazlı filtre slotları her zaman üst barda
- **Değer gruplama**: Kategorik eşleştirme + sayısal aralık tanımlama (sorgu zamanında uygulanır)
- **4 tema**: Açık, Koyu, Minimal, Renkli — CSS değişkenleriyle anlık geçiş
- **2 dil**: Türkçe (varsayılan) ve İngilizce
- **Export**: Excel (.xlsx 3 sayfa), PDF (chart başına sayfa), JSON config
- **Kalıcı durum**: IndexedDB ve OPFS — sayfa yenilense bile her şey duruyor

### Gizlilik garantisi

- Hiçbir analytics SDK'sı yüklenmez
- Hiçbir custom webfont indirilmez (system font stack kullanılır)
- Yüklenen dosyalar OPFS'de saklanır (tarayıcı sandboxlı dosya sistemi)
- Yapılandırmalar IndexedDB'de saklanır (Dexie ile)
- Tüm SQL DuckDB-WASM içinde çalışır

### Teknoloji

| Katman | Araç |
|---|---|
| Framework | React 18.3 + TypeScript 5.6 (strict mode) |
| Build | Vite 6 |
| Stil | Tailwind CSS 3.4 + CSS custom properties |
| State | Zustand 5 |
| Veritabanı | DuckDB-WASM 1.29 (in-browser SQL) |
| Charts | ECharts 6 |
| Grid | react-grid-layout 2.2 |
| Tablolar | @tanstack/react-table 8 |
| i18n | i18next 23 |
| Saklama | Dexie 4 (IndexedDB) + OPFS |

### Geliştirme kurulumu

Node 20.18.0 gerekli (`.nvmrc` ile pin'lenmiş).

```bash
# Kur
npm install

# Dev sunucusu (http://localhost:5173)
npm run dev

# Tip kontrolü
npm run typecheck

# Testler (Vitest)
npm test

# Lint
npm run lint

# Production build (./dist üretir)
npm run build

# Build'i lokal preview et
npm run preview
```

### GitHub Pages yayını

İki branch stratejisi:
- **`main`** — kaynak kod
- **`gh-pages`** — yalnızca derlenmiş `dist/` (GitHub Actions otomatik yönetir)

`main`'e her push'ta `.github/workflows/deploy.yml` workflow'u tetiklenir:
1. typecheck + testler (deploy gate)
2. `npm run build` (`VITE_BASE` repo adından türetilir)
3. `peaceiris/actions-gh-pages` ile `./dist` → `gh-pages` branch

GitHub Pages settings'inde **Source: Deploy from branch → gh-pages** seçili olmalı.

#### Cross-Origin-Isolation

DuckDB-WASM'ın `eh` bundle'ı `SharedArrayBuffer` ister, bu da `Cross-Origin-Embedder-Policy` ve `Cross-Origin-Opener-Policy` header'ları gerektirir. GitHub Pages bu header'ları set edemez, bu yüzden [`coi-serviceworker`](public/coi-serviceworker.js) (MIT, gzuidhof tarafından) shim'i `index.html`'de ilk yüklenir ve aynı-origin fetch'leri doğru header'larla yeniden serve eder.

### Lisans

MIT — `LICENSE` dosyasına bakın.

---

## English

### Why?

Traditional BI tools (Tableau, Power BI, etc.) require uploading data to the cloud. **exceltocharts** runs every query in the browser via DuckDB-WASM — your files never leave the page, no network requests after load, no telemetry.

### Highlights

- Zero runtime network calls
- Million-row CSV / XLSX processing in the browser
- 5 widget kinds (KPI, bar, line, pie, compare table) + drag-and-drop layout
- Period A vs B comparison mode with delta KPIs
- Pinned filter slots, value groupings (categorical + numeric bucketing)
- 4 themes (light, dark, minimal, colorful) via CSS variables
- TR / EN locales
- Excel (.xlsx), PDF, and JSON config export
- All state persisted to IndexedDB + OPFS

### Stack

React 18 · TypeScript 5.6 (strict) · Vite 6 · Tailwind 3.4 · Zustand 5 · DuckDB-WASM 1.29 · ECharts 6 · react-grid-layout · @tanstack/react-table · i18next · Dexie + OPFS.

### Setup

Requires Node 20.18.0 (pinned via `.nvmrc`).

```bash
npm install
npm run dev          # http://localhost:5173
npm run typecheck
npm test
npm run lint
npm run build        # → ./dist
npm run preview
```

### Deployment

`main` → built `dist/` → `gh-pages` branch (served by GitHub Pages). The deploy is fully automated by `.github/workflows/deploy.yml`; the COOP/COEP polyfill in `public/coi-serviceworker.js` keeps DuckDB-WASM's `eh` bundle working on GH Pages.

### License

MIT — see `LICENSE`.
