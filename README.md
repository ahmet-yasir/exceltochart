# exceltochart

> Privacy-first, browser-only Business Intelligence dashboard. Excel ve CSV dosyalarınızı sürükle-bırak yükleyin, sıfır kod ile interaktif paneller oluşturun. **Verileriniz tarayıcınızdan asla çıkmaz.**

🌐 **Canlı demo / Live demo:** https://exceltochart.ahmetyasirkulaksiz.com.tr

[Türkçe](#türkçe) · [English](#english)

---

## Türkçe

### Neden bu proje?

Geleneksel BI araçları (Tableau, Power BI vb.) verileri buluta yüklemenizi zorunlu kılar. **exceltochart** tüm hesaplamayı tarayıcı içinde DuckDB-WASM ile yapar — dosyalarınız hiçbir sunucuya gönderilmez, ağ çağrısı yapılmaz, telemetri toplamaz.

### Özellikler

- **Sıfır ağ çağrısı** — yüklemeden sonra tüm işlemler offline çalışır
- **DuckDB-WASM** ile dosyaları tarayıcıda işleme
- **5 widget türü**: KPI kartı, bar, çizgi, pasta grafik, karşılaştırma tablosu
- **Karşılaştırma modu**: A vs B dönem analizi, delta KPI'lar, yan yana grafikler
- **Sabit (pinned) filtreler**: sütun-bazlı filtre slotları her zaman üst barda
- **Değer gruplama**: Kategorik eşleştirme + sayısal aralık tanımlama (sorgu zamanında uygulanır)
- **4 tema**: Açık, Koyu, Minimal, Renkli — CSS değişkenleriyle anlık geçiş
- **2 dil**: Türkçe (varsayılan) ve İngilizce
- **Dışa aktarım**: Excel (.xlsx 3 sayfa), PDF (chart başına sayfa), JSON config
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
npm install
```

```bash
npm run dev
```

Dev sunucusu varsayılan olarak http://localhost:5173 adresinde açılır.

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run lint
```

```bash
npm run build
```

Production çıktısı `./dist` klasörüne yazılır.

```bash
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

### Why this project?

Traditional BI tools (Tableau, Power BI, etc.) require uploading data to the cloud. **exceltochart** runs every computation in the browser via DuckDB-WASM — your files are never sent to any server, no network calls are made, and no telemetry is collected.

### Features

- **Zero network calls** — after load, everything works offline
- **DuckDB-WASM** processes files directly in the browser
- **5 widget kinds**: KPI card, bar, line, pie chart, comparison table
- **Comparison mode**: A vs B period analysis, delta KPIs, side-by-side charts
- **Pinned filters**: column-based filter slots always present in the top bar
- **Value groupings**: categorical mapping + numeric bucketing (applied at query time)
- **4 themes**: Light, Dark, Minimal, Colorful — instant switch via CSS variables
- **2 languages**: Turkish (default) and English
- **Export**: Excel (.xlsx, 3 sheets), PDF (one page per chart), JSON config
- **Persistent state**: IndexedDB and OPFS — everything survives a page reload

### Privacy guarantees

- No analytics SDK is loaded
- No custom webfonts are downloaded (system font stack is used)
- Uploaded files are stored in OPFS (the browser's sandboxed file system)
- Configurations are stored in IndexedDB (via Dexie)
- All SQL runs inside DuckDB-WASM

### Tech stack

| Layer | Tool |
|---|---|
| Framework | React 18.3 + TypeScript 5.6 (strict mode) |
| Build | Vite 6 |
| Styling | Tailwind CSS 3.4 + CSS custom properties |
| State | Zustand 5 |
| Database | DuckDB-WASM 1.29 (in-browser SQL) |
| Charts | ECharts 6 |
| Grid | react-grid-layout 2.2 |
| Tables | @tanstack/react-table 8 |
| i18n | i18next 23 |
| Storage | Dexie 4 (IndexedDB) + OPFS |

### Development setup

Requires Node 20.18.0 (pinned via `.nvmrc`).

```bash
npm install
```

```bash
npm run dev
```

The dev server opens at http://localhost:5173 by default.

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run lint
```

```bash
npm run build
```

The production bundle is written to `./dist`.

```bash
npm run preview
```

### GitHub Pages deployment

Two-branch strategy:
- **`main`** — source code
- **`gh-pages`** — only the built `dist/` (managed automatically by GitHub Actions)

Every push to `main` triggers the `.github/workflows/deploy.yml` workflow:
1. typecheck + tests (deploy gate)
2. `npm run build` (`VITE_BASE` is derived from the repo name)
3. `peaceiris/actions-gh-pages` publishes `./dist` → the `gh-pages` branch

In GitHub Pages settings, **Source: Deploy from branch → gh-pages** must be selected.

#### Cross-Origin-Isolation

DuckDB-WASM's `eh` bundle requires `SharedArrayBuffer`, which in turn requires the `Cross-Origin-Embedder-Policy` and `Cross-Origin-Opener-Policy` headers. GitHub Pages cannot set these headers, so the [`coi-serviceworker`](public/coi-serviceworker.js) shim (MIT, by gzuidhof) is loaded first in `index.html` and re-serves same-origin fetches with the correct headers.

### License

MIT — see the `LICENSE` file.
