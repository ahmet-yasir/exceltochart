# Geliştirici Kılavuzu — ExcelToCharts

> Bu doküman, projenin **mimari iskeletini, her dosyanın amacını,
> önemli fonksiyonların yan etkilerini ve modüller arası bağımlılık
> haritasını** içerir. Bir yz modeline atıldığında veya yeni bir
> geliştiriciye verildiğinde projenin tamamına hâkim olmasını sağlar.

İlk okuma sırası tavsiyesi:
1. § 1 (Vizyon + kısıtlar) — neden böyle yapıldığı.
2. § 2 (Katmanlı mimari) — büyük resim.
3. § 3 (Veri akışı) — bir tıklamadan sonuca kadar yolculuk.
4. § 4 (Dosya rehberi) — referans olarak. Belirli bir özelliğe
   gireceğinde ilgili bölümü oku.
5. § 5 (Etkileşim haritası) — bir dosya değiştirilince başka neresi
   etkileniyor.

---

## 1. Vizyon ve kısıtlar

### 1.1 Vizyon

**Production-grade, browser-only Business Intelligence dashboard.**
Excel/CSV yükle, no-code interaktif gösterge tablosu kur. Her şey
client-side: backend yok, telemetri yok, CDN font yok.

- **Hedef ölçek**: 100k+ satır, 60 FPS.
- **Hedef kullanıcı**: Hassas verisini SaaS'a yüklemek istemeyen
  analistler.

### 1.2 Hard kısıtlar (brief §2'den)

1. **Zero-server**: backend yok, runtime network call yok. Network sekmesi
   normal kullanımda boş olmalı.
2. **Data sovereignty**: tüm parse/filter/aggregation tarayıcıda.
3. **Performans hedefleri**: 100k satır < 200ms filter, ana thread < 50ms
   blok, < 250MB memory, < 1.5s FCP.
4. **TypeScript strict**, no `any`, no `@ts-ignore`, no `eslint-disable`
   açıklamasız.
5. **Persistence**: sadece IndexedDB + OPFS, localStorage **yok**.
6. **No unapproved features**: brief'te olmayan özellik eklenmez.
7. **No silent stack swaps**: paket çalışmazsa rapor edilir, alternatif
   onaysız enjekte edilmez.
8. **html2canvas yasak** (brief §14) — chart export ECharts.getDataURL
   üzerinden.

---

## 2. Katmanlı mimari (L1-L5)

```
┌─────────────────────────────────────────────┐
│  L1: Presentation (React komponentleri)    │  render only
├─────────────────────────────────────────────┤
│  L2: State (Zustand)                       │  spec/UI state
├─────────────────────────────────────────────┤
│  L3: Query Orchestrator (hooks + cache)    │  dedup, subscribe
├─────────────────────────────────────────────┤
│  L4: Data Engine (Web Worker + DuckDB-WASM)│  raw data
├─────────────────────────────────────────────┤
│  L5: Persistence (IndexedDB + OPFS)        │  files + configs
└─────────────────────────────────────────────┘
```

**Cardinal kural**: React asla raw row dizilerine dokunmaz. Komponentler
yalnızca aggregated sonuçları görür (tipik < 1000 satır).

### 2.1 L1 — Presentation

- `src/app/App.tsx` — shell.
- `src/widgets/*.tsx` — KPI, chart, table.
- `src/features/**/*.tsx` — modal/panel/form'lar (upload, filtre,
  query builder, vb.).
- `src/components/*.tsx` — atomic (sidebar, modal, toggle, panel).

### 2.2 L2 — State (Zustand)

`src/store/` altında 10 store. Tek bir Redux yok — her bağımsız
endişe kendi store'unda.

### 2.3 L3 — Query Orchestrator

- `src/hooks/useQueryResult.ts` — bir widget bir QuerySpec'e subscribe
  olur, hash'lenir, worker'a gönderilir, sonuç döner.
- `src/engine/spec-hash.ts` — deterministik hash → cache key.
- `src/engine/worker-client.ts` — main thread → worker köprüsü +
  crash recovery.

### 2.4 L4 — Data Engine

- `src/workers/query.worker.ts` — DuckDB-WASM instance + LRU cache +
  Comlink RPC.
- `src/engine/*.ts` — pure SQL builder'ları, pivot fonksiyonları,
  profiler.

### 2.5 L5 — Persistence

- `src/persistence/config-db.ts` — Dexie schema (v1→v11), tüm config
  tabloları.
- DuckDB tabloları OPFS'te tutulur (worker yönetir).

---

## 3. Veri akışı

### 3.1 Dosya yükleme

```
UploadButton.handleFiles(file)
  → getQueryWorker().loadFile(file)
    → makeTableName(fileName)  [worker]
    → ensureUtf8(buffer)
    → insertCsvAsTable / insertXlsxChunked
    → createTypedView          [DuckDB DESCRIBE + type probes]
    → buildPreview(viewName)   [≤ 100 rows]
  → addDataset(preview, fileName)
  → profileDataset(datasetId)  [background]
    → runProfileWithConnection
  → refreshStorage()
```

### 3.2 Bir widget'ın çizilmesi

```
Widget.tsx (dispatch)
  → buildSpec(widget, filters, sqlType, valueGroupings)
                                            [pure, widget-spec.ts]
  → useQueryResult(spec)
    → hashSpec(spec)
    → worker.executeQuery(spec)  veya  worker.executeCompareQuery(...)
      → buildSql(spec) / buildCompareSql(spec, config)
      → conn.query(sql)
      → toJsRow(arrowRow)        [bigint → number]
    → setData({ specHash, rows, durationMs })
  → BarChartWidget.useMemo(option, [data, ...])
  → useEChartsInstance(option)
    → echarts.init(el)
    → instance.setOption(option, { notMerge: true })
  → useChartRegistration(id, title, getInstance)
                                  [PDF export erişimi için]
```

### 3.3 Filtre uygulama

```
PinnedFilterBar → setDraft(column, draft)
                  [pinned-filters-store]
[user clicks Apply]
  → handleApply():
    → removeFilter(col, oldValue)
    → addFilter({ column, operator, value, source:'manual' })
                  [dataset-store]
  → useQueryResult re-fires (spec değişti)
  → spec.filters → buildSql WHERE clause
```

### 3.4 Dışa aktarım (Excel)

```
ExcelExportButton → getQueryWorker()
  → getExportRowCount(req)    [hard/warn limit kontrolü]
  → exportFilteredRows(req):
    → buildExportSql + visibleColumns
    → conn.query → tableRows
    → forEach(widget): buildSpec → buildSql → query → widgetData
    → buildExportWorkbook({ table, widgetData, chartImages, i18n })
      → writeTableSheet
      → writeChartDataSheet (compare/breakdown variants)
      → writeChartImagesSheet
    → wb.xlsx.writeBuffer() → ArrayBuffer
  → Blob([buffer]) → download
```

---

## 4. Dosya rehberi

> Her dosya: **rol**, **export'lar**, **yan etkiler**, **etkileşim
> notları**.

### 4.1 `src/workers/`

#### `query.worker.ts`
- **Rol**: Tüm data engine operasyonlarını barındıran Comlink RPC
  endpoint'i. DuckDB-WASM instance'ı burada yaşar.
- **Önemli fonksiyonlar**:
  - `ensureDuckDb()` — singleton init promise (5 widget aynı anda
    mount olunca tek DB instance'ı paylaşır).
  - `makeTableName(fileName)` — `[^\p{L}\p{N}_]` karakterlerini `_`
    yaparak güvenli identifier üretir + counter.
  - `ensureUtf8(buffer)` — UTF-8 değilse latin1 → UTF-8 transcode.
  - `insertCsvAsTable(h, buffer, name)` — DuckDB `read_csv_auto`
    `all_varchar=true` ile tüm sütunları string olarak alır.
  - `prepareXlsx(buffer)` + `insertXlsxChunked` — SheetJS ile XLSX
    ayrıştırma, 10k satırlık chunk'larda CSV'ye çevirip DuckDB'ye
    INSERT. Yüzde formatlı sütunlar metadata olarak işaretlenir.
  - `createTypedView(h, rawTable, overrides?)` — `buildTypeProbes` ile
    sütun başına 6 probe (std_num, tr_num, 4 tarih formatı). ≥ 90%
    cast başarısı tipi belirler. Override varsa probe yerine
    `buildOverrideExpr` çıktısı kullanılır. Sonuçta `<table>_v` VIEW
    oluşturulur; query/preview hep view üzerinden.
  - `executeQueryInner(h, spec)` — LRU cache + `buildSql` + arrow → JS.
  - `executeCompareQuery(spec, config, labels)` — `buildCompareSql` +
    cache key olarak `compare:` prefix.
  - `exportFilteredRows(req)` — hard limit kontrolü + tablo + her widget
    için ayrı sorgu + `buildExportWorkbook` → ArrayBuffer.
- **Yan etkiler**:
  - Modül seviyesi state: `initPromise`, `datasetCounter`,
    `percentColumnsMap`, `rawTableMap`, `queryCache`, `metrics`,
    `profileCache`.
  - LRU max 64 entries.
  - Metrics buffer max 30 son sorgu.
- **Etkileşim**: tüm `engine/*` modülleri buradan import edilir.
- **Bilinen sorunlar**: 938 satır (brief §7 ihlal); bkz.
  `audit/03-revision-targets.md` R-2.

### 4.2 `src/engine/`

> Saf SQL builder'ları + worker yardımcıları. DuckDB instance'ına
> bağımlı **değildir** (`profiler.runProfileWithConnection` istisna).

#### `spec-hash.ts`
- `hashSpec(spec)` — FNV-1a 32-bit, filter sıralama-invariant, JSON
  canonical. LRU cache key.

#### `sql-utils.ts`
- `escId(name)` — `"` escape ile DuckDB identifier.
- `escVal(v)` — primitif → SQL literal.
- `buildCondition(filter, colExpr?)` — filter → WHERE parçası. `colExpr`
  callback'i transform CASE expression'larıyla beraber çalışmayı sağlar.

#### `build-sql.ts`
- `buildSql(spec)` — SELECT/FROM/WHERE/GROUP BY/ORDER BY/LIMIT inşası.
  `groupByBuckets` set'liyse DATE_TRUNC, `transforms` set'liyse
  `buildTransformExpr` ile CASE.
- `formatSqlForDisplay(sql)` — UI önizleme için cosmetic line break.

#### `build-compare-sql.ts`
- `buildCompareSql({ spec, config })` — iki dönemin OR'lu WHERE'i +
  `__period__` tag + period-relative date alignment (B dönemini A'nın
  takvimine kaydırarak). Preview shape (no aggregation) + aggregate
  shape iki branch.

#### `compare-bounds.ts`
- `periodBounds(granularity, period)` — `[start, end)` ISO tarih çifti.

#### `column-overrides.ts`
- `buildOverrideExpr(col, override)` — manuel tip override için
  TRY_CAST / try_strptime expression'ı.

#### `value-transforms.ts`
- `buildTransformExpr(transform)` — synonym map veya numeric bin için
  CASE WHEN expression'ı. `trLower` + `trLowerJs` Türkçe-aware
  normalization (İ→i, I→ı).

#### `distinct-values.ts`
- `buildDistinctValuesSql({ source, column, search, limit, transform })`
  — multi-select filter popover için top-N distinct sorgu, frekansla
  birlikte. `limit+1` çeker → hasMore tespiti.

#### `export-sql.ts`
- `buildExportSql({ source, columns, filters, transforms })` — Excel
  export için projection.
- `buildExportCountSql(...)` — cheap row-count probe (hard limit
  kontrolü öncesi).

#### `widget-spec.ts`
- **`buildSpec(widget, filters, sqlType, valueGroupings)`** — UI ↔
  worker sözleşmesi. KPI/chart ayrımı, breakdown/extraMetrics gating,
  isTimeAxis tespiti, transform pickleme (cache key sade kalsın diye
  sadece ilgili kolonlar).
- `WIDGET_METRIC_ALIAS = 'metric'` (D-014), `DEFAULT_CHART_LIMIT = 10`,
  `DEFAULT_BREAKDOWN_LIMIT = 8`, `BREAKDOWN_SAFETY_ROW_CAP = 10_000`.
- `isNumericSqlType(sqlType)`, `aggregationsForColumn(col)` — UI'nin
  agregasyon seçeneklerini tip-aware filtrelemesi için.

#### `profiler.ts`
- `inferSemanticHint(sqlType, columnName, sampleValues)` — country /
  currency / email / date / id heuristik.
- `runProfileWithConnection(conn, viewName, columns)` — `WITH s AS
  (… USING SAMPLE 10000 ROWS)` ile null ratio + distinct count + top
  N sample values.

#### `crash-tracker.ts`
- `recordCrash(tracker, now)` — 10s pencerede 3 crash → poisoned flag.

#### `worker-client.ts`
- `getQueryWorker()` — Comlink wrapped worker remote (lazy spawn).
- `subscribeToWorkerGeneration(cb)` — worker respawn'larda widget'ları
  refire etmek için.
- `_resetWorkerClientForTests`, `_terminateWorkerForCleanup` —
  test/cleanup için.

#### `build-export-workbook.ts`
- `buildExportWorkbook(input)` — 3 sayfalı `.xlsx` üretir. ExcelJS
  lazy import (D-026). Compare table side-by-side layout, breakdown
  pivot block, chart PNG embedding.

### 4.3 `src/store/` (10 Zustand store)

| Store | Sorumluluğu |
|---|---|
| `dataset-store` | Dataset registry + global filters + drilldown history |
| `widgets-store` | (datasetId, mode) → widget listesi + Dexie sync |
| `pinned-filters-store` | Pinned column listesi + per-slot drafts |
| `compare-config-store` | Compare-mode aktif config (D-020) |
| `mode-store` | Normal / Compare modu, preferences'ta saklanır |
| `ui-store` | theme + active modal/nav/widget-settings panel slot'u |
| `storage-store` | navigator.storage.estimate cache + threshold |
| `table-vis-store` | DataTable column visibility (session-state) |
| `widget-runtime-store` | Compare-table widget'larının rendered row count'u (grid sizing) |
| `import-config-store` | Son içeri alınan dashboard config (re-open için) |

**Tüm store'lar** Dexie'ye fire-and-forget yazar (silent catch). Yorum
satırları "Non-fatal" diye işaretler.

### 4.4 `src/persistence/config-db.ts`

- `ConfigDB extends Dexie` — singleton `configDb`.
- 8 tablo: kpiLayouts, chartLayouts, preferences, widgets,
  pinnedFilters, columnOverrides, valueGroupings, compareConfigs.
- Schema versiyonu 1 → 11. v7 rollback ve v8-v11 backup/drop/restore
  paterni (Dexie keyPath değişimi izin vermediği için).
- `layoutKey(datasetId, mode)` — synthetic PK.
- `layoutTable(zone)` — kpi/chart için doğru tabloyu döner.

### 4.5 `src/features/` (özellik bazında klasörler)

#### `features/dashboard/`
- `DashboardGrid.tsx` — KPI zone + chart zone, iki ayrı RGL.
- `Widget.tsx` — WidgetConfig'i widget tipine göre uygun komponente
  yönlendirir.
- `default-layouts.ts` — `zoneDims`, `computeZoneLayout` (persisted +
  auto-place), `compareTableExtraRows` (top-N row count'a göre snug fit).
- `use-persisted-layout.ts` — RGL layout'unu Dexie'den hidrasyonu +
  debounced yazma (300ms).

#### `features/upload/`
- `UploadButton.tsx` — sidebar dosya seçici.
- `UploadDropZone.tsx` — empty-state landing surface.

#### `features/filters/`
- `FilterBar.tsx` — üst filtre çubuğu shell'i.
- `FilterChip.tsx` — manual filter chip + remove.
- `column-types.ts` — `isDateType`, `isNumericType`, `isTextType`,
  `opsForType`, `parseValue`.
- `pinned/PinnedFilterBar.tsx` — slot grid + Apply/Reset.
- `pinned/{TextSlot,NumericSlot,DateSlot}.tsx` — tip bazlı slot UI.
- `pinned/ManagePinnedFiltersModal.tsx` (gerçekte Form) — pinned column
  picker.

#### `features/query-builder/`
- `QueryBuilderModal.tsx` (gerçekte Form) — yeni widget ekleme formu.
- `WidgetSettingsModal.tsx` (gerçekte RightPanel) — mevcut widget'ın
  ayarlarını düzenleme.

#### `features/column-settings/`
- `ColumnSettingsModal.tsx` — manuel tip override.
- `ColumnSettingsButton.tsx` — sidebar trigger.
- `ColumnMatchCheckButton.tsx` — son import için review modal'ı yeniden
  açar.

#### `features/value-groupings/`
- `MapEditor.tsx` — bulk distinct value selector → label assigner.
- `BinEditor.tsx` — numeric bin'ler.
- `ValueGroupingsModal.tsx` — sütun seçimi + MapEditor/BinEditor host.

#### `features/compare/`
- `CompareConfigPanel.tsx` — granülerlik + dönem dropdown'ları +
  Karşılaştır/Temizle.
- `CompareEmptyHint.tsx` — bir dönem hiç veri vermezse warning.
- `pivot.ts` — `pivotCompareRows`, `buildCompareDeltas`, `truncatePivot`,
  `summarizeCompareKpi`. İçinde lokal `categoryKey` kopyası (epoch
  normalize için).
- `format-period.ts` — `formatPeriod(t, granularity, period)` →
  "Mart 2025" / "Q1 2025" / vs.

#### `features/breakdown/`
- `pivot.ts` — `pivotBreakdownRows` — primary × breakdown × metric
  → categories + series.
- `category-key.ts` — `categoryKey(v)` ortak helper.

#### `features/save-load/`
- `export-config.ts` — `buildConfig`, `serializeConfig` (pure).
- `import-config.ts` — `parseConfig`, `planImport`, `applyImport` (pure).
- `column-match.ts` — Levenshtein + sqlType bonus fuzzy matcher.
- `apply.ts` — `exportDashboard`, `downloadJson`, `persistImport`,
  `performImport` (Dexie + store yan etkileri).
- `ImportReviewModal.tsx` — kullanıcının her sütun için map/skip
  kararı verdiği modal.
- `SaveLoadButtons.tsx` — sidebar butonları.

#### `features/export/`
- `ChartExportButton.tsx` — ECharts.getDataURL ile per-chart PNG.
- `ExcelExportButton.tsx` — worker'a ExportRequest yollar, blob indirir.
- `DashboardPdfButton.tsx` — jsPDF lazy import + A4 yatay PDF.
- `chart-registry.ts` — `registerChart`, `listCharts`,
  `useChartRegistration` hook'u. PDF export için canlı chart instance'larına
  erişim.
- `compare-table-registry.ts` — aynı pattern, compare-table widget'ları
  için (DOM tabanlı, getInstance yerine getSnapshot).

### 4.6 `src/widgets/`

#### `WidgetContainer.tsx`
- Tüm widget'lar için ortak shell: başlık çubuğu + drag handle +
  settings/remove butonları + loading overlay + error boundary +
  optional footer note.
- `WidgetErrorBoundary` class component (React zorunluluğu) —
  `componentDidCatch` log + `retry` (epoch bump ile re-mount).

#### `KpiCard.tsx`
- Tek sayı kart + compare modunda 3-tier hierarchy (headline + caption
  + delta).

#### `BarChart.tsx` / `LineChart.tsx`
- ECharts category axis + value axis. Compare/breakdown gating tek
  useMemo içinde. (Bu iki dosya ~%85 duplicate; bkz. revision-target
  R-1.)

#### `PieChart.tsx`
- Pie/donut + label format seçeneği + opsiyonel "Toplam: N" badge
  (canvas graphic).

#### `CompareTableWidget.tsx`
- Winners/losers iki tablo yan yana. `useCompareTableRegistration` ile
  PDF export'a snapshot publish'ler.

#### `DataTable.tsx`
- TanStack Table + sorting + visibility + pagination (25/page) +
  ExcelExportButton entegrasyonu.

#### `ReloadButton.tsx`
- Per-widget reload — `useQueryResult.reload()` çağırır, cache invalidate
  + reload counter bump.

#### `chart-axis-config.ts`
- Tema bazlı tick color, `categoryXAxis`, `valueYAxis`, `paletteColors`,
  `formatAxisLabel` (date), `formatBucketedDate`, `formatNumber` (tr-TR
  locale), grid margin helper'ları.

### 4.7 `src/components/`

| Dosya | Rol |
|---|---|
| `Sidebar.tsx` | 64px rail + 240px sub-panel host. NAV_ITEMS sabiti. |
| `ThemeSwitcher.tsx` | 4 tema radio group, sub-panel içinde. |
| `LanguageSwitcher.tsx` | TR/EN select. Dexie'ye persist. |
| `ModeToggle.tsx` | Normal ↔ Compare segmented toggle. |
| `PrivacyModal.tsx` | Gizlilik detay modal. |
| `PrivacyIndicator.tsx` | **Ölü dosya** — kullanılmıyor. |
| `BasicTable.tsx` | **Ölü dosya** — Phase 1 preview. |
| `DevPanel.tsx` | `?dev=1` veya DEV build'de görünür diagnostics. |
| `StorageQuotaPanel.tsx` | Storage bar + Tümünü temizle butonu. |

### 4.8 `src/hooks/`

- `useEChartsInstance(option, onClick?)` — init/dispose/setOption/
  resize/dispose. Echarts registry'sini bu modülde yapıyor.
- `useFocusTrap(enabled?)` — modal focus-trap.
- `useQueryResult(spec, debounceMs?)` — spec'i hash'leyip worker'a
  yollar, debounce + race-guard + worker generation invalidation +
  compare-mode dispatch + reload counter.

### 4.9 `src/lib/`

- `clear-all.ts` — `clearAllStorage()`: in-memory + Dexie + worker
  termination.
- `focus-trap.ts` — `findFocusable`, `nextFocusTarget` pure DOM helper'ları.
- `sanitize-filename.ts` — Excel/PDF indirme adı için.
- `storage-estimate.ts` — `classifyStorage`, `readStorageEstimate`,
  `formatBytes`. D-027 thresholds (warn 80%, block 95%).
- `html2canvas-stub.ts` — Vite alias hedefi; jsPDF'in `doc.html()`
  pluginini bloke eder (brief §14).
- `assert.ts` — **Ölü modül** (prod'da kullanılmıyor).

### 4.10 `src/themes/`

- `theme-config.ts` — 4 tema metadata + `applyTheme` (document
  data-theme attribute) + `CHART_PALETTES`.
- `tokens.css` — CSS değişkenleri (theme-aware renkler).

### 4.11 `src/i18n/`

- `index.ts` — i18next init, browser-language detection, TR fallback.
- `locales/{tr,en}/common.json` — flat key katalogları.

### 4.12 `src/types/`

| Dosya | İçerik |
|---|---|
| `query.ts` | QuerySpec, FilterExpression, ColumnTransform, ExportRequest, WidgetExportSpec, QueryResult, ChartImage |
| `widget.ts` | WidgetKind, WidgetConfig, ChartOptions, ColorPalette |
| `dataset.ts` | ColumnMeta, DatasetPreview, DatasetStatus, ColumnOverride |
| `dashboard-config.ts` | DashboardConfig v1+v2, LegacyDashboardConfigV1 |

### 4.13 `src/app/`

- `App.tsx` — pano shell (sub-panels + top bar + grid + WidgetSettingsRightPanel
  + PrivacyModal).
- `main.tsx` — boot path: `ensureConfigDbOpens` (D-020 recovery) +
  `initUiStore` + `loadStoredLocale` + `initModeStore` + render.
- `index.css` — Tailwind globalleri.

### 4.14 `tests/unit/` (26 dosya)

Hepsi `vitest run`. Pure helper'lar test ediliyor; DuckDB worker'a
entegrasyon testi yok (bkz. R-9, R-12).

### 4.15 `public/`

- `coi-serviceworker.js` — GH Pages için COOP/COEP header shim'i
  (SharedArrayBuffer için DuckDB-WASM `eh` bundle gereği).
- `CNAME` — custom domain (`exceltochart.ahmetyasirkulaksiz.com.tr`).

### 4.16 `.github/workflows/deploy.yml`

- Push to main → typecheck + test + build → `peaceiris/actions-gh-pages`
  ile `gh-pages` branch'e push.
- VITE_BASE override yok (custom domain, base = `/`).

---

## 5. Etkileşim haritası

Hangi dosya değiştirilirse hangi diğer dosyaları kontrol etmelisin:

### Şema değişikliği

- `src/types/query.ts:QuerySpec` → `src/engine/build-sql.ts`,
  `build-compare-sql.ts`, `spec-hash.ts`, `widget-spec.ts`,
  `useQueryResult.ts`, `workers/query.worker.ts`, tüm widget'lar.
- `src/types/widget.ts:WidgetConfig` → `widgets-store.ts`,
  `features/save-load/{export,import}-config.ts`, `dashboard/Widget.tsx`,
  `query-builder/*`, `dashboard/default-layouts.ts`.
- `src/types/dashboard-config.ts` → `CONFIG_VERSION` bumpı + migration
  helper.

### SQL builder değişikliği

- `engine/sql-utils.ts` → tüm SQL üretici modüller (4-5 dosya).
- `engine/build-sql.ts` ↔ `engine/build-compare-sql.ts` — paralel
  yapı, biri değişince ötekini kontrol et.
- `value-transforms.ts` (CASE expression) → distinct-values, build-sql,
  export-sql, build-compare-sql, build-export-workbook (compare/
  breakdown pivot).

### Persistence şema değişikliği

- `config-db.ts` versiyon bumpı → her okuyan store
  (widgets-store, pinned-filters-store, vb.) ve `features/save-load/`
  güncellenmeli. **Eski versiyon migration'ı eklenmeli**, brief §11.3
  testing discipline gereği test eklenmeli.

### i18n key değişikliği

- `src/i18n/locales/tr/common.json` değişti → en/common.json'ı da
  güncelle, yoksa `tests/unit/i18n.test.ts` kırar.

### Worker API değişikliği

- `query.worker.ts:QueryWorkerApi` → `worker-client.ts` (re-export),
  `useQueryResult.ts`, `useUpload*`, `Save/LoadButtons`, vb.

### Theme değişikliği

- `themes/tokens.css` (CSS) — sadece görsel, kod tarafına dokunma.
- `themes/theme-config.ts:CHART_PALETTES` — `useEChartsInstance`
  doğrudan tüketir.

### Yeni widget türü ekleme

1. `types/widget.ts:WidgetKind` union'ına ekle.
2. `engine/widget-spec.ts:buildSpec` içinde gerekirse yeni dal.
3. `widgets/` altında yeni komponent.
4. `features/dashboard/Widget.tsx` dispatch listesine ekle.
5. `features/query-builder/QueryBuilderModal.tsx:ALL_KIND_OPTIONS`
   güncelle.
6. `features/dashboard/default-layouts.ts:zoneDims` boyut tanımla.
7. `features/export/build-export-workbook` ve `DashboardPdfButton`
   render dalı.
8. i18n key'ler (`queryBuilder.kind.*`, `widgetActions.*`).
9. Unit test: spec hash, layout, render.

---

## 6. Geliştirme komutları

```bash
npm install              # ilk kurulum
npm run dev              # Vite dev server (varsayılan port 5173)
npm run typecheck        # tsc --noEmit (sıfır hata zorunlu)
npm test                 # vitest run --reporter=dot
npm run test:ui          # Vitest UI
npm run lint             # ESLint
npm run format           # Prettier
npm run build            # tsc -b + vite build (dist/ üretir)
npm run preview          # build edilmiş dist'i preview eder
```

CI: GitHub Actions her push'ta typecheck + test + build → gh-pages
push.

---

## 7. Sık karşılaşılan tuzaklar

### 7.1 React Strict Mode + ECharts

`useEChartsInstance` strict mode double-invocation altında doğru
çalışır (`[]` dep array'de init/dispose döngüsü, instance ref ile).
Değiştirirken test et: 50 mount/unmount cycle sonrası heap snapshot.

### 7.2 BigInt boundary

DuckDB BIGINT → Comlink → bigint. Her sorgu sonucu manuel olarak
`number`'a çeviriliyor (5+ yerde tekrarlanan loop). `>2^53` aşan
sayılar precision kaybeder; pratik datasetlerde nadir.

### 7.3 Dexie migration

Yeni bir versiyon eklenince eski sürümden upgrade path'i mutlaka
test edilmeli. Mevcut hâliyle v7 rollback + v8-v11 backup/restore
testi yok — bkz. R-9.

### 7.4 Compare-mode SQL'de LIMIT

`buildCompareSql` deliberately LIMIT'i atlıyor. Top-N kapatmak A'da
küçük olan kategoride B kesilebilir (period karşılaştırması bozulur).
Client-side `truncatePivot` üzerinden yapılıyor.

### 7.5 Worker spawn + COOP/COEP

DuckDB-WASM `eh` bundle SharedArrayBuffer gerektirir → COOP/COEP
header'ları zorunlu. GitHub Pages bunları set edemediğinden
`public/coi-serviceworker.js` shim'i devreye girer (page load'da
SW kayıt, sonra reload).

### 7.6 Vite alias

`html2canvas` ve `dompurify` `lib/html2canvas-stub.ts`'e alias'lı.
jsPDF bunları unconditional import ediyor ama biz `doc.html()` çağırmıyoruz
— stub çağrılırsa fırlatır.

### 7.7 IndexedDB key ↔ value transformi

`layoutKey(datasetId, mode)` separator `|` — eğer bir gün datasetId
içinde `|` olursa collision. Şu an `makeTableName` izin vermiyor.

### 7.8 Pano persistence

Pano kalıcı ama:
- Filter state **session-state**, persist edilmez.
- Drilldown history **session-state**.
- Table column visibility **session-state**.
- Theme + locale + mode preferences'a yazılır.

### 7.9 Widget mode geçişi

`Widget` config'i hem `datasetId` hem `mode` taşır. Mode flip
edildiğinde `widgets-store.loadForDataset` `[datasetId+mode]` index'i
ile yeni mod'un widget'larını çeker.

### 7.10 Compare-mode dosya export'unda

`exportFilteredRows` her widget için ayrı SQL çalıştırır. `w.compare`
varsa `buildCompareSql`, yoksa `executeQueryInner` (cache fayda
sağlayabilir).

---

## 8. Performans karakteristikleri

| Metrik | Hedef | Mevcut durum |
|---|---|---|
| 100k satır filter response | < 200ms | ✅ (D-020 spec'ten) |
| 100k satır FPS | 60 | ✅ |
| FCP | < 1.5s | ✅ (vendor chunk splitting) |
| Memory | < 250MB / 100k | ✅ |
| Worker query LRU | 64 entry | ⚠️ ölçülmemiş hit-rate |
| Profile query | < 1s / 30-col | ⚠️ N+1 paterni (R-10) |

Dev panel (`?dev=1`) FPS + p95 + heap canlı gözlemlemek için.

---

## 9. Brief uyum kontrol listesi

Brief §6 "Definition of done":

| Kriter | Durum |
|---|---|
| 100k satır load + filter + agg donmasız | ✅ |
| Network panel boş (normal kullanım) | ✅ |
| 4 tema, anlık geçiş | ✅ |
| Config export/import + smart mapping | ✅ |
| 10 dk aktif kullanım sonrası memory leak yok | ⚠️ ölçülmemiş |
| Lighthouse Perf > 90, A11y > 95 | ⚠️ ölçülmemiş |
| Full keyboard navigation | ✅ kısmi (focus-trap, skip-to-content) |
| Worker crash recovery | ✅ (crash-tracker, 3-in-10s poison) |
| IndexedDB quota overflow flow | ✅ (D-027) |
| TS strict zero error | ✅ |
| Brief 300-satır per file kuralı | ❌ 12 dosya ihlal |

---

## 10. İlgili kaynaklar

- `PROJECT_BRIEF.md` — ürün vizyonu + hard kısıtlar (mutlak okuma).
- `CLAUDE.md` — kısa çalışma kuralları (auto-load).
- `docs/DECISIONS.md` — D-001 ile başlayan ADR-lite log.
- `docs/SESSION_STATE.md` — son oturum sonu durumu.
- `docs/phases/` — Phase 1-12 plan + report dokümanları.
- `docs/audit/` — bu denetim çıktıları (index, findings, summary,
  revision-targets).
- `docs/i18n-audit.md` + `docs/i18n-review.md` — i18n kapsam analizi.
- `docs/notes/partial-load-investigation.md` — kısmi yükleme sorunu
  araştırması.

---

## 11. Hızlı kişiselleştirme örnekleri

### Yeni bir agregasyon eklemek

1. `types/query.ts:Aggregation` union'a ekle (örn. `'p90'`).
2. `engine/widget-spec.ts:NUMERIC_AGGS` listesini güncelle.
3. `engine/build-sql.ts` içinde `agg.toUpperCase()` mantığını incele;
   `P90(col)` için özel SQL gerekir.
4. i18n: `queryBuilder.aggregations.p90` key'lerini ekle.
5. Test: `tests/unit/build-sql.test.ts` + `widget-spec.test.ts`.

### Yeni bir tarih formatı eklemek

1. `types/dataset.ts:ColumnDateFormat` union'a ekle.
2. `engine/column-overrides.ts:DATE_PARSERS` map'i.
3. `workers/query.worker.ts:DATE_FORMATS` array'i.
4. `features/column-settings/ColumnSettingsModal.tsx:DATE_FORMAT_LABELS`
   etiket.
5. Test: `tests/unit/column-overrides.test.ts`.

### Yeni bir filter operator'ı eklemek

1. `types/query.ts:FilterOperator` union'a ekle.
2. `engine/sql-utils.ts:buildCondition` switch'ine ekle.
3. `features/filters/column-types.ts` ilgili `*_OPS` array'ine.
4. `pinned-filters-store.ts:isEmptyDraft` dallanması.
5. i18n: `filters.op.<new>` + `filters.chip.<new>` keyleri.
6. Test: `tests/unit/build-sql.test.ts`.

### Yeni bir theme eklemek

1. `themes/theme-config.ts:ThemeName` union, `THEME_LIST`,
   `CHART_PALETTES` güncelle.
2. `themes/tokens.css` içinde `[data-theme="newtheme"]` selector +
   CSS değişkenleri.
3. `widgets/chart-axis-config.ts:AXIS_TEXT_COLOR` map'i.
4. i18n: `theme.options.newtheme` key'i.

### Yeni bir export formatı eklemek (örneğin CSV)

1. `engine/export-sql.ts` zaten projection üretebiliyor; sadece
   tablo bazlı export ise mevcut yeterli.
2. Worker'da yeni RPC: `exportCsv(req)` — `buildExportSql` çağırıp
   sonuçları CSV stringe çevir.
3. UI: `features/export/CsvExportButton.tsx` ekle.
4. App sidebar'a sub-panel butonu olarak ekle.
5. Test: `tests/unit/csv-export.test.ts`.
