# Geliştirici Kılavuzu — ExcelToCharts

> Bu doküman, projenin **mimari iskeletini, her dosyanın amacını,
> önemli fonksiyonların yan etkilerini ve modüller arası bağımlılık
> haritasını** içerir. Bir yz modeline atıldığında veya yeni bir
> geliştiriciye verildiğinde projenin tamamına hâkim olmasını sağlar.
>
> **Sürüm:** Phase 13 audit-revisions (2026-05-21) ardından
> güncellendi. Önceki sürüm denetim öncesi yapıyı anlatıyordu;
> bu sürüm 17 audit hedefini içeriyor (worker split, excel split,
> pivot taşıma, dataset-store split, App.tsx split, dead-code
> temizliği, yeniden adlandırmalar, vb.).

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
   açıklamasız. Mevcut 4 `eslint-disable` `useQueryResult` + `PieChart`
   içinde, hepsinin "plan to remove" yorumu var (R-12).
5. **Persistence**: sadece IndexedDB + OPFS, localStorage **yok**.
6. **No unapproved features**: brief'te olmayan özellik eklenmez.
7. **No silent stack swaps**: paket çalışmazsa rapor edilir, alternatif
   onaysız enjekte edilmez.
8. **html2canvas yasak** (brief §14) — chart export ECharts.getDataURL
   üzerinden. `lib/html2canvas-stub.ts` jsPDF'in dolaylı import'ları
   için Vite alias hedefi.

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

- `src/app/App.tsx` — pano shell (sub-panels + top bar + grid +
  WidgetSettingsRightPanel + PrivacyModal). Phase 13'te 566 → ~300
  satıra indirildi; banner ve dashboard-name editor ayrı dosyalara
  çıkarıldı (R-6).
- `src/app/DashboardNameInput.tsx` — top-bar inline editör.
- `src/app/use-dashboard-lifecycle.ts` — widget loading + Dexie
  valueGroupings rehydration effect'leri (R-6).
- `src/widgets/*.tsx` — KPI, chart, table.
- `src/features/**/*.tsx` — modal/panel/form'lar (upload, filtre,
  query builder, compare banner, vb.).
- `src/components/*.tsx` — atomic (sidebar, toggle, panel).

### 2.2 L2 — State (Zustand)

`src/store/` altında 10 store. Tek bir Redux yok — her bağımsız
endişe kendi store'unda. Phase 13'te `dataset-store` ikiye bölündü:
filtreler ve drilldown history `filters-store`'a taşındı (R-8).

### 2.3 L3 — Query Orchestrator

- `src/hooks/useQueryResult.ts` — bir widget bir QuerySpec'e subscribe
  olur, hash'lenir, worker'a gönderilir, sonuç döner. Phase 13'te 10
  case'lik kapsamlı test eklendi (R-12); `eslint-disable` yorumları
  "plan to remove on React 19" açıklamasıyla belgelendi.
- `src/engine/spec-hash.ts` — deterministik hash → cache key.
- `src/engine/worker-client.ts` — main thread → worker köprüsü +
  crash recovery.

### 2.4 L4 — Data Engine

Phase 13 öncesi tek `query.worker.ts` (938 satır) idi. R-2'de 5
modüle bölündü:

- `src/workers/query.worker.ts` — yalnızca `Comlink.expose(api)` +
  tip re-export'u (≈ 25 satır).
- `src/workers/api.ts` — `QueryWorkerApi` sözleşmesi + dispatch
  tablosu (executeQueryInner ile birlikte; bkz. § 4.1).
- `src/workers/file-ingest.ts` — CSV/XLSX alımı, typed-view
  construction, buildPreview.
- `src/workers/cache.ts` — LRU query cache + metrics + profile cache.
- `src/workers/duckdb-handles.ts` — DuckDB-WASM lifecycle + bundled
  asset URL'leri.
- `src/workers/arrow-utils.ts` — Arrow→JS row helper'ları (`toJsRow`,
  `toJsRowSafe`).
- `src/engine/*.ts` — pure SQL builder'ları, profiler.
- `src/engine/pivots/*.ts` — compare ve breakdown pivot (Phase 13'te
  `features/`'den buraya taşındı, layer ihlali çözüldü — R-3).
- `src/engine/excel/*.ts` — 5 modül (`helpers`, `types`,
  `table-sheet`, `chart-data-sheet`, `chart-images-sheet`). Workbook
  builder eskiden tek 789 satırlık dosyaydı, R-3'te bölündü.

### 2.5 L5 — Persistence

- `src/persistence/config-db.ts` — Dexie schema (v1→v11), tüm config
  tabloları. Phase 13'te migration zinciri kapsamlı test edildi (R-9).
- DuckDB tabloları OPFS'te tutulur (worker yönetir).

---

## 3. Veri akışı

### 3.1 Dosya yükleme

```
UploadButton  /  UploadDropZone
  → useUploadHandler().handleFile(file)            [features/upload/use-upload-handler.ts]
    → storage block check
    → setStatus({ kind: 'loading', fileName })
    → getQueryWorker().loadFile(file)               [workers/api.ts]
      → makeTableName(fileName)                     [file-ingest.ts]
      → ensureUtf8(buffer)                          [file-ingest.ts]
      → insertCsvAsTable | insertXlsxChunked
      → createTypedView                             [DESCRIBE + 6 probe per column]
      → buildPreview(viewName)                      [≤ 1000 rows]
    → addDataset(preview, fileName)                 [dataset-store]
    → configDb.preferences.get('dashboardName:…')  [rehydrate user-set label]
    → profileDataset(datasetId)                     [background]
      → runProfileWithConnection
    → refreshStorage()
```

`useUploadHandler` Phase 13'te `UploadButton` ve `UploadDropZone`
arasındaki duplicate `handleFiles` mantığını kapsadı (R-7).

### 3.2 Bir widget'ın çizilmesi

```
Widget.tsx
  → RENDERERS[widget.kind](ctx)                     [Record<WidgetKind, …>, R-19]
  → buildSpec(widget, filters, sqlType, valueGroupings)
                                                    [engine/widget-spec.ts]
  → useQueryResult(spec)
    → hashSpec(spec)
    → worker.executeQuery(spec)  veya  worker.executeCompareQuery(...)
      → buildSql(spec) / buildCompareSql(spec, config)
      → conn.query(sql)
      → toJsRow(arrowRow)                           [workers/arrow-utils.ts]
    → setData({ specHash, rows, durationMs })

# BarChart / LineChart için
  → useCategoryChartOption({ kind, data, spec, … })  [widgets/, R-1]
    → pivotCompareRows / pivotBreakdownRows          [engine/pivots/]
    → categoryXAxis + valueYAxis + seriesFactory
  → useEChartsInstance(option)
  → useChartRegistration(id, title, getInstance)    [features/export/]
```

### 3.3 Filtre uygulama

```
PinnedFilterBar → setDraft(column, draft)
                  [pinned-filters-store]
[user clicks Apply]
  → handleApply():
    → useFiltersStore.removeFilter(col, oldValue)   [R-8]
    → useFiltersStore.addFilter({ column, operator, value })
                                                    [mergeDrilldown helper for same-col eq drilldown]
  → useQueryResult re-fires (spec değişti)
  → spec.filters → buildSql WHERE clause
```

Dataset-store lifecycle event'leri (addDataset, setActiveDataset,
removeDataset, clearAll, applyOverrides) artık
`useFiltersStore.getState().reset()` ile cross-store reset
tetikliyor.

### 3.4 Dışa aktarım (Excel)

```
ExcelExportButton → getQueryWorker()
  → getExportRowCount(req)                          [hard/warn limit kontrolü]
  → exportFilteredRows(req):
    → buildExportSql + visibleColumns
    → conn.query → tableRows
    → forEach(widget): buildSpec → buildSql → query → widgetData
    → buildExportWorkbook({ table, widgetData, chartImages, i18n })
                                                    [thin orchestrator, R-3]
      → writeTableSheet                             [engine/excel/table-sheet.ts]
      → writeChartDataSheet                         [chart-data-sheet.ts]
      → writeChartImagesSheet                       [chart-images-sheet.ts]
    → wb.xlsx.writeBuffer() → ArrayBuffer
  → Blob([buffer]) → download
```

---

## 4. Dosya rehberi

> Her dosya: **rol**, **export'lar**, **yan etkiler**, **etkileşim
> notları**.

### 4.1 `src/workers/`

Phase 13'te 5 dosyaya bölündü. Eskiden tek `query.worker.ts`'in
938 satırı şimdi şu hale geldi:

#### `query.worker.ts` (~25 satır)
- **Rol**: Yalnızca Comlink bootstrap. `import { api } from './api'`
  + `export type { QueryWorkerApi, WorkerMetrics } from './api'` +
  `Comlink.expose(api)`. Worker entry point.
- **Yan etkiler**: Comlink port aktivasyonu.

#### `api.ts`
- **Rol**: Public Comlink RPC sözleşmesi (`QueryWorkerApi`) + her
  RPC'nin gerçekleştiriminin yaşadığı `api: QueryWorkerApi` const.
  Main thread sadece bu yüzeyle konuşur.
- **Önemli üyeler**:
  - `QueryWorkerApi` — 14 RPC: `ping`, `loadFile`, `getPreview`,
    `executeQuery`, `executeCompareQuery`, `invalidateCache`,
    `invalidateCompareCache` (R-20 yeni), `profileDataset`,
    `invalidateProfile`, `distinctValues`, `applyColumnOverrides`,
    `getExportRowCount`, `exportFilteredRows`, `getMetrics`,
    `getDateColumnYearRange`.
  - `executeQueryInner(h, spec)` — LRU cache lookup + `buildSql` +
    `conn.query` + `toJsRow` + cache set. Private.
  - `MAX_EXPORT_ROWS = 1_000_000` — D-023 hard cap.
- **Yan etkiler**: `ensureDuckDb()`, `lru*`, `profile*`,
  `file-ingest` helper'larını çağırır.

#### `file-ingest.ts`
- **Rol**: CSV/XLSX alımı + typed-view rebuild + preview üretimi.
- **Önemli fonksiyonlar**:
  - `makeTableName(fileName)` — `[^\p{L}\p{N}_]` karakterleri `_`
    ile sanitize + counter.
  - `ensureUtf8(buffer)` — UTF-8 değilse latin1 → UTF-8 transcode
    (Windows-1254 Türkçe Excel exportları için).
  - `insertCsvAsTable(h, buffer, name)` — `read_csv_auto` +
    `all_varchar=true`. `escId(name)` ile güvenli identifier (R-2).
  - `prepareXlsx`, `sheetRowsToCsv`, `buildCsvRow`,
    `insertXlsxChunked` — SheetJS → 10k satırlık chunk'lar →
    DuckDB INSERT. Percent kolonları metadata olarak işaretler.
  - `createTypedView(h, rawTable, overrides?)` — `buildTypeProbes`
    ile sütun başına 6 probe (std_num, tr_num, 4 tarih formatı).
    ≥ 90% (`PROBE_MIN_RATIO`) cast başarısı tipi belirler.
  - `buildPreview(handles, tableName, limit)` — count + DESCRIBE +
    LIMIT N + `toJsRowSafe` (bigint → string Comlink boundary için).
- **Yan etkiler**: Modül-seviyesi `datasetCounter`,
  `percentColumnsMap`, `rawTableMap`. `getRawTable` ile dışarı
  erişim (`applyColumnOverrides` için).

#### `cache.ts`
- **Rol**: LRU query cache + dev panel metrikleri + profile cache.
- **Önemli üyeler**:
  - `lruGet/lruSet/lruInvalidate(source)` — normal + compare key
    prefix'lerini de tarar.
  - `lruInvalidateCompare(source)` — yalnız `compare:` prefix'ini
    siler (R-20; normal-mode cache'i sıcak kalır).
  - `recordDuration`, `getMetricsSnapshot` — son 30 sorgu süresi
    + hit/miss + cache size.
  - `profileGet/profileSet/profileInvalidate` — dataset profil cache.
- **Yan etkiler**: Modül-seviyesi `queryCache` Map (max 64),
  `metrics`, `profileCache`. Pure state — DuckDB bağımsız.

#### `duckdb-handles.ts`
- **Rol**: DuckDB-WASM lifecycle. Bundle URL'leri (`?url` import) +
  singleton init promise.
- `ensureDuckDb()` — eş zamanlı 5 widget mount olursa tek instance
  paylaşır.

#### `arrow-utils.ts`
- **Rol**: Arrow row → JS object dönüşümü. Phase 13 öncesi 5 yerde
  duplicate idi (R-2).
- `toJsRow(row)` — bigint'leri `Number`'a çevirir; QueryResult
  döndüren path'ler için (executeQuery, executeCompareQuery, export
  widget query).
- `toJsRowSafe(row)` — bigint'leri **string**'e çevirir; preview
  path'i için (Comlink structured-clone Chromium edge-case).

### 4.2 `src/engine/`

> Saf SQL builder'ları + worker yardımcıları. DuckDB instance'ına
> bağımlı **değildir** (`profiler.runProfileWithConnection` istisna).

#### `spec-hash.ts`
- `hashSpec(spec)` — FNV-1a 32-bit, filter sıralama-invariant, JSON
  canonical. LRU cache key.

#### `sql-utils.ts`
- `escId(name)` — `"` escape ile DuckDB identifier.
- `escVal(v)` — primitif → SQL literal.
- `escStr(v)` — string-only escape (R-4'te eklendi). Phase 13'te
  4 dosyadaki kopya kaldırıldı.
- `buildCondition(filter, colExpr?)` — filter → WHERE parçası.
  `colExpr` callback transform CASE expression'larıyla beraber
  çalışmayı sağlar.

#### `build-sql.ts`
- `buildSql(spec)` — SELECT/FROM/WHERE/GROUP BY/ORDER BY/LIMIT.
  `groupByBuckets` set'liyse DATE_TRUNC, `transforms` set'liyse
  `buildTransformExpr` ile CASE.
- `formatSqlForDisplay(sql)` — UI önizleme için cosmetic line break.
  `WidgetSettingsRightPanel`'in "SQL göster" toggle'ında kullanılır.

#### `build-compare-sql.ts`
- `buildCompareSql({ spec, config })` — iki dönemin OR'lu WHERE'i +
  `__period__` tag + period-relative date alignment. Preview shape
  (no aggregation) + aggregate shape iki branch.

#### `compare-bounds.ts`
- `periodBounds(granularity, period)` — `[start, end)` ISO tarih çifti.

#### `column-overrides.ts`
- `buildOverrideExpr(col, override)` — manuel tip override için
  TRY_CAST / try_strptime expression'ı. `escId` `sql-utils.ts`'ten
  import (R-4).

#### `value-transforms.ts`
- `buildTransformExpr(transform)` — synonym map veya numeric bin için
  CASE WHEN expression'ı. `trLower` + `trLowerJs` Türkçe-aware
  normalization (İ→i, I→ı). `escId`/`escStr` `sql-utils.ts`'ten
  import (R-4).

#### `distinct-values.ts`
- `buildDistinctValuesSql({ source, column, search, limit, transform })`
  — multi-select filter popover için top-N distinct sorgu. `escId`/
  `escStr` `sql-utils.ts`'ten import (R-4).

#### `export-sql.ts`
- `buildExportSql({ source, columns, filters, transforms })` — Excel
  export için projection.
- `buildExportCountSql(...)` — cheap row-count probe (hard limit
  kontrolü öncesi).

#### `widget-spec.ts`
- **`buildSpec(widget, filters, sqlType, valueGroupings)`** — UI ↔
  worker sözleşmesi. KPI/chart ayrımı, breakdown/extraMetrics gating,
  isTimeAxis tespiti, transform pickleme.
- `WIDGET_METRIC_ALIAS = 'metric'` (D-014), `DEFAULT_CHART_LIMIT = 10`,
  `DEFAULT_BREAKDOWN_LIMIT = 8`, `BREAKDOWN_SAFETY_ROW_CAP = 10_000`.
- `isNumericSqlType`, `aggregationsForColumn` — tip-aware UI seçim.

#### `profiler.ts`
- `inferSemanticHint(sqlType, columnName, sampleValues)` — country /
  currency / email / date / id heuristik.
- `runProfileWithConnection(conn, viewName, columns)` — her sütun
  için ayrı distinct sorgu (N+1 paterni — R-10 ertelendi). `escId`
  `sql-utils.ts`'ten import (R-4).

#### `crash-tracker.ts`
- `recordCrash(tracker, now)` — 10s pencerede 3 crash → poisoned flag.

#### `worker-client.ts`
- `getQueryWorker()` — Comlink wrapped worker remote (lazy spawn).
  `QueryWorkerApi` tipini `@/workers/query.worker`'dan import eder
  (re-export → `api.ts`).
- `subscribeToWorkerGeneration(cb)` — respawn'larda widget refire.
- `_resetWorkerClientForTests`, `_terminateWorkerForCleanup`.

#### `build-export-workbook.ts` (~55 satır, thin orchestrator)
- `buildExportWorkbook(input)` — ExcelJS lazy import (D-026), 3
  sayfayı `engine/excel/*` modüllerine delege eder.
- `BuildWorkbookInput`, `WidgetExportData` tipleri
  `engine/excel/types.ts`'ten re-export (back-compat).

#### `engine/excel/helpers.ts`
- Ortak stil/coerce/format primitifleri:
  - `ALL_BORDERS`, `HEADER_FILL`, `MIN_COL_WIDTH`, `MAX_COL_WIDTH`.
  - `styleHeaderCell`, `applyTableBorders(sheet, startRow, endRow,
    colCount, startCol=1)` — eski `applyTableBordersRange` ile
    birleştirildi (P3 polish).
  - `isDateSqlType`, `dateNumFmt`, `pickNumericNumFmt`,
    `pickInlineNumericFmt(v)`, `pickInlineDeltaFmt(v)` — eski
    repeated `Number.isInteger ? '#,##0' : '#,##0.##'` paterni
    helper'a alındı.
  - `coerceToDate(v)` — **R-3 fix**: `> 1e14` (μs aralığı)
    ise 1000'e böl → DuckDB-WASM'in μs TIMESTAMP'lerini doğru
    işle. Önceki implementasyon yıl 50000+ üretiyordu.
  - `toCellValue`, `approxCellLen`, `autoColumnWidth`,
    `stripDataUrl`, `toArrayBuffer`.
- Test: `tests/unit/excel-helpers.test.ts` (26 case, R-3'te
  eklendi).

#### `engine/excel/types.ts`
- `BuildWorkbookInput`, `WidgetExportData`, `BuildWorkbookI18n`.
  `build-export-workbook.ts` re-export eder.

#### `engine/excel/table-sheet.ts`
- `writeTableSheet(wb, input)` — Sheet 1 "Veri".

#### `engine/excel/chart-data-sheet.ts`
- `writeChartDataSheet(wb, input)` + standart/breakdown/compare-table
  alt-blokları (Sheet 2 "Grafik Verisi"). Pivot'lar
  `engine/pivots/`'ten import.

#### `engine/excel/chart-images-sheet.ts`
- `writeChartImagesSheet(wb, input)` — Sheet 3 "Grafikler". Chart
  PNG embed.

#### `engine/pivots/compare.ts`
- `pivotCompareRows`, `truncatePivot`, `buildCompareDeltas`,
  `summarizeCompareKpi`, `PivotedCompare`, `CompareDeltaRow`,
  `CompareKpi`. `categoryKey` `@/lib/date-format`'tan (R-11).
- Phase 13'te `features/compare/`'den buraya taşındı (R-3 layer
  ihlali fix'i).
- Test: `tests/unit/compare-pivot.test.ts`.

#### `engine/pivots/breakdown.ts`
- `pivotBreakdownRows(rows, primaryCol, breakdownCol, metricAlias,
  opts)` → categories + series. Primary/breakdown top-N truncation +
  preserveOrder (time axis için).
- Phase 13'te `features/breakdown/`'den taşındı.
- Test: `tests/unit/breakdown-pivot.test.ts`.

### 4.3 `src/store/` (11 Zustand store)

| Store | Sorumluluğu |
|---|---|
| `dataset-store` | Yalnız dataset registry + lifecycle hooks. Phase 13'te filters/drilldown ayrıldı (R-8). |
| `filters-store` | **R-8 yeni**. `filters`, `drilldownHistory`, `addFilter/removeFilter/clearFilters/undoDrilldown/reset`. Cross-store reset için `reset()` action. |
| `widgets-store` | (datasetId, mode) → widget listesi + Dexie sync |
| `pinned-filters-store` | Pinned column listesi + per-slot drafts |
| `compare-config-store` | Compare-mode aktif config (D-020). Phase 13'te `invalidateCompareCache` RPC'ye yönlendirildi (R-20) ve catch'ler `console.warn` ile loglanır (R-24). |
| `mode-store` | Normal / Compare modu, preferences'ta saklanır |
| `ui-store` | theme + active modal/nav/widget-settings panel slot'u |
| `storage-store` | navigator.storage.estimate cache + threshold |
| `table-vis-store` | DataTable column visibility (session-state) |
| `widget-runtime-store` | Compare-table widget'larının rendered row count'u (grid sizing) |
| `import-config-store` | Son içeri alınan dashboard config (re-open için) |

**Tüm store'lar** Dexie'ye fire-and-forget yazar. R-24'te
compare-config-store ve config-db migration restore catch'lerine
`console.warn(...)` eklendi; diğer catch'ler bilinçli olarak sessiz
(D-027 yan etkisi, vs.).

### 4.4 `src/persistence/config-db.ts`

- `ConfigDB extends Dexie` — singleton `configDb`.
- 8 tablo: kpiLayouts, chartLayouts, preferences, widgets,
  pinnedFilters, columnOverrides, valueGroupings, compareConfigs.
- Schema versiyonu 1 → 11. v7 rollback ve v8-v11 backup/drop/restore
  paterni (Dexie keyPath değişimi izin vermediği için).
- `layoutKey(datasetId, mode)` — synthetic PK.
- `layoutTable(zone)` — kpi/chart için doğru tabloyu döner.
- **R-24**: v8 backup ve v10 restore catch'leri artık
  `console.warn(...)` ile loglanıyor.
- **Test**: `tests/unit/config-db.test.ts` (6 case, R-9'da eklendi)
  — fresh install, v6→v11 upgrade with data, v1→v11 legacy drop,
  v6 widgets without mode → upgrade stamps, multi-dataset key
  rewrite, empty upgrade temp-store cleanup. `fake-indexeddb` devDep
  ile çalışır.

### 4.5 `src/features/` (özellik bazında klasörler)

#### `features/dashboard/`
- `DashboardGrid.tsx` — KPI zone + chart zone, iki ayrı RGL.
- `Widget.tsx` — Phase 13'te `Record<WidgetKind, …>` dispatch
  tablosuna (R-19) dönüştürüldü. Per-kind renderer'lar
  exhaustive — yeni `WidgetKind` compile-time error.
- `default-layouts.ts` — `zoneDims`, `computeZoneLayout`,
  `compareTableExtraRows`.
- `use-persisted-layout.ts` — RGL layout'unu Dexie'den hidrasyonu +
  debounced yazma (300ms).

#### `features/upload/`
- `UploadButton.tsx` — sidebar dosya seçici (UI shell).
- `UploadDropZone.tsx` — empty-state landing drop zone (UI shell).
- `use-upload-handler.ts` — **R-7 yeni**. İki UI shell'in
  paylaştığı ingest lifecycle (storage check, worker load,
  dashboardName rehydrate, profile, error report, storage refresh)
  + `isAcceptedFile` extension guard.

#### `features/filters/`
- `FilterBar.tsx` — üst filtre çubuğu shell'i. `useFiltersStore`
  tüketici (R-8).
- `FilterChip.tsx` — manual filter chip + remove.
- `column-types.ts` — `isDateType`, `isNumericType`, `isTextType`,
  `opsForType`, `parseValue`.
- `pinned/PinnedFilterBar.tsx` — slot grid + Apply/Reset. R-8'de
  `useFiltersStore`'a geçti.
- `pinned/{TextSlot,NumericSlot,DateSlot}.tsx` — tip bazlı slot UI.
- `pinned/ManagePinnedFiltersForm.tsx` — pinned column picker.
  (R-22'de `Modal.tsx` → `Form.tsx` rename.)

#### `features/query-builder/`
- `QueryBuilderForm.tsx` — yeni widget ekleme formu. (R-22'de
  `Modal.tsx` → `Form.tsx` rename.)
- `WidgetSettingsRightPanel.tsx` — mevcut widget'ın ayarlarını
  düzenleme paneli. (R-22'de `Modal.tsx` → `RightPanel.tsx`.)

#### `features/column-settings/`
- `ColumnSettingsModal.tsx` — manuel tip override.
- `ColumnSettingsButton.tsx` — sidebar trigger.
- `ColumnMatchCheckButton.tsx` — son import için review modal'ı
  yeniden açar.

#### `features/value-groupings/`
- `MapEditor.tsx` — bulk distinct value selector → label assigner.
- `BinEditor.tsx` — numeric bin'ler.
- `ValueGroupingsModal.tsx` — sütun seçimi + MapEditor/BinEditor host.

#### `features/compare/`
- `CompareBanner.tsx` — **R-6 yeni**. Compare-mode banner + içeride
  CompareConfigPanel render. App.tsx'ten çıkarıldı.
- `CompareConfigPanel.tsx` — granülerlik + dönem dropdown'ları +
  Karşılaştır/Temizle.
- `CompareEmptyHint.tsx` — bir dönem hiç veri vermezse warning.
- `format-period.ts` — `formatPeriod(t, granularity, period)` →
  "Mart 2025" / "Q1 2025" / vs.
- **Not**: `pivot.ts` Phase 13'te `engine/pivots/compare.ts`'e
  taşındı (R-3 layer ihlali fix'i).

#### `features/breakdown/` (Phase 13 sonrası boş)
- Önceki `pivot.ts` ve `category-key.ts` taşındı/silindi (R-3 +
  R-11 sonrası). Klasör artık kullanılmıyor.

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
  `useFiltersStore` tüketici.
- `DashboardPdfButton.tsx` — jsPDF lazy import + A4 yatay PDF.
  Roboto TTFs `?url` import ile same-origin fetch (D-030).
- `create-registry.ts` — **R-18 yeni**. `createRegistry<TEntry>()`
  generic helper'ı.
- `chart-registry.ts` — `registerChart`, `listCharts`,
  `useChartRegistration`. `create-registry`'yi tüketir.
- `compare-table-registry.ts` — aynı pattern, compare-table widget'ları
  için (DOM tabanlı, getInstance yerine getSnapshot). `create-registry`
  tüketici.

### 4.6 `src/widgets/`

#### `WidgetContainer.tsx`
- Tüm widget'lar için ortak shell + `WidgetErrorBoundary` class
  component.

#### `KpiCard.tsx`
- Tek sayı kart + compare modunda 3-tier hierarchy. `summarizeCompareKpi`
  `@/engine/pivots/compare`'den.

#### `BarChart.tsx` / `LineChart.tsx`
- **R-1**: Eskiden ~%85 birebir aynı 300+ satırlık dosyalardı.
  Phase 13'te ~100 satırlık thin shell'ler oldu. Bütün layout +
  pivot logic `use-category-chart-option.ts`'te.

#### `use-category-chart-option.ts`
- **R-1 yeni**. `useCategoryChartOption({ kind, data, spec, theme,
  options, seriesNames, dateBucket, breakdownBy, breakdownLimit,
  primaryLimit })` → `{ option, compareInfo }`. `kind: 'bar' | 'line'`
  yalnız series factory içinde dallanır; diğer her yer ortak.

#### `PieChart.tsx`
- Pie/donut + label format seçeneği + opsiyonel "Toplam: N" badge.

#### `CompareTableWidget.tsx`
- Winners/losers iki tablo yan yana. `useCompareTableRegistration` ile
  PDF export'a snapshot publish. Pivot'lar `@/engine/pivots/compare`.

#### `DataTable.tsx`
- TanStack Table + sorting + visibility + pagination (25/page) +
  ExcelExportButton entegrasyonu. R-11'de `formatDDMMYYYY` ve `pad2`
  `@/lib/date-format`'tan import.

#### `ReloadButton.tsx`
- Per-widget reload — `useQueryResult.reload()`.

#### `chart-axis-config.ts`
- Tema bazlı tick color, `categoryXAxis`, `valueYAxis`, `paletteColors`,
  `formatAxisLabel`, `formatBucketedDate`, `formatNumber` (tr-TR).
- R-11'de `pad2` ve `formatDDMMYYYY` `@/lib/date-format`'tan import.

### 4.7 `src/components/`

| Dosya | Rol |
|---|---|
| `Sidebar.tsx` | 64px rail + 240px sub-panel host. NAV_ITEMS sabiti. |
| `ThemeSwitcher.tsx` | 4 tema radio group, sub-panel içinde. Label çevirisi `t('theme.options.<id>')` üzerinden (P3 polish'te `ThemeMeta.label` field'ı silindi). |
| `LanguageSwitcher.tsx` | TR/EN select. `resolveLocale(tag)` ile SUPPORTED_LOCALES-aware fallback (P3 polish). |
| `ModeToggle.tsx` | Normal ↔ Compare segmented toggle. |
| `PrivacyModal.tsx` | Gizlilik detay modal. |
| `DevPanel.tsx` | `?dev=1` veya DEV build'de görünür diagnostics. |
| `StorageQuotaPanel.tsx` | Storage bar + Tümünü temizle butonu. |

> Phase 13 öncesi listedeki `BasicTable.tsx` ve `PrivacyIndicator.tsx`
> R-14'te ölü dosya olarak silindi.

### 4.8 `src/hooks/`

- `useEChartsInstance(option, onClick?)` — init/dispose/setOption/
  resize.
- `useFocusTrap(enabled?)` — modal focus-trap.
- `useQueryResult(spec, debounceMs?)` — spec'i hash'leyip worker'a
  yollar; debounce + race-guard + worker generation invalidation +
  compare-mode dispatch + reload counter. **R-12**: 10 case'lik
  test, `eslint-disable` yorumları "plan to remove on React 19 —
  switch to useEffectEvent" açıklamasıyla belgelendi.

### 4.9 `src/lib/`

- `date-format.ts` — **R-11 yeni**. `MIN_EPOCH_MS`, `pad2`,
  `formatDDMMYYYY`, `isoFromEpoch`, `categoryKey`. 4 modüldeki
  duplicate'i (`engine/pivots/compare`, `engine/pivots/breakdown`,
  `widgets/chart-axis-config`, `widgets/DataTable`) tek noktaya
  indirir.
- `merge-drilldown.ts` — **R-8 yeni**. `mergeDrilldown(existing,
  next)` — same-col eq drilldown'ları `in`'e birleştirir. Pure
  helper.
- `clear-all.ts` — `clearAllStorage()`: in-memory + Dexie + worker
  termination.
- `focus-trap.ts` — `findFocusable`, `nextFocusTarget`.
- `sanitize-filename.ts` — Excel/PDF indirme adı için.
- `storage-estimate.ts` — `classifyStorage`, `readStorageEstimate`,
  `formatBytes`. D-027 thresholds (warn 80%, block 95%).
- `html2canvas-stub.ts` — Vite alias hedefi; jsPDF'in `doc.html()`
  pluginini bloke eder (brief §14).

> Phase 13 öncesi listedeki `assert.ts` R-14'te silindi.

### 4.10 `src/themes/`

- `theme-config.ts` — 4 tema metadata (`{ id, swatch }`; `label`
  field'ı P3 polish'te silindi) + `applyTheme` + `CHART_PALETTES`.
- `tokens.css` — CSS değişkenleri.

### 4.11 `src/i18n/`

- `index.ts` — i18next init, browser-language detection
  (`resolveLocale(navigator.language)` ile SUPPORTED_LOCALES
  fallback), TR default. (P3 polish: `LOCALE_STORAGE_KEY` dead
  export'u silindi.)
- `locales/{tr,en}/common.json` — flat key katalogları.

### 4.12 `src/types/`

| Dosya | İçerik |
|---|---|
| `query.ts` | QuerySpec, FilterExpression, ColumnTransform, ExportRequest, WidgetExportSpec, QueryResult, ChartImage |
| `widget.ts` | WidgetKind, WidgetConfig, ChartOptions, ColorPalette |
| `dataset.ts` | ColumnMeta, DatasetPreview, DatasetStatus, ColumnOverride |
| `dashboard-config.ts` | DashboardConfig v1+v2, LegacyDashboardConfigV1 |

### 4.13 `src/app/`

- `App.tsx` — pano shell (~300 satır; R-6'da 566'dan azaltıldı).
- `DashboardNameInput.tsx` — **R-6 yeni**. Top-bar inline editör.
- `use-dashboard-lifecycle.ts` — **R-6 yeni**. Widget loading +
  Dexie valueGroupings rehydration effect'leri. Selector seçimi
  ("depend on id, not entry") yorumla beraber bu modülde.
- `main.tsx` — boot path: `ensureConfigDbOpens` (D-020 recovery) +
  `initUiStore` + `loadStoredLocale` + `initModeStore` + render.
  R-15 (visible recovery screen) ertelendi.
- `index.css` — Tailwind globalleri.

### 4.14 `tests/unit/` (30 dosya, 328 test)

Phase 13'te 4 yeni test dosyası + 1 silindi (smoke.test.ts ile
birlikte `lib/assert.ts`):

| Yeni dosya | Kapsam | Case |
|---|---|---|
| `config-db.test.ts` | v0→v11 migration zinciri | 6 (R-9) |
| `useQueryResult.test.tsx` | hook spec/mode/compare/reload/generation | 10 (R-12) |
| `excel-helpers.test.ts` | coerceToDate μs guard + formatters + auto width | 26 (R-3) |
| `dataset-store.test.ts` | applyOverrides semantics (dashboardName preservation, vb.) | 8 (R-16) |
| `filters-store.test.ts` | mergeDrilldown + store actions | 11 (R-8) |

Hepsi `vitest run`. Pure helper'lar + (artık) store + (artık) hook
test ediliyor; DuckDB worker'ın bütününe entegrasyon testi yok.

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
  `useQueryResult.ts`, `workers/api.ts`, tüm widget'lar.
- `src/types/widget.ts:WidgetConfig` → `widgets-store.ts`,
  `features/save-load/{export,import}-config.ts`, `dashboard/Widget.tsx`
  (`RENDERERS` table'ı genişlet), `query-builder/*`,
  `dashboard/default-layouts.ts`.
- `src/types/dashboard-config.ts` → `CONFIG_VERSION` bumpı + migration
  helper.

### SQL builder değişikliği

- `engine/sql-utils.ts` → tüm SQL üretici modüller (5 dosya). `escId`/
  `escStr` artık tek noktada (R-4).
- `engine/build-sql.ts` ↔ `engine/build-compare-sql.ts` — paralel
  yapı, biri değişince ötekini kontrol et.
- `value-transforms.ts` (CASE expression) → distinct-values, build-sql,
  export-sql, build-compare-sql, `engine/excel/chart-data-sheet.ts`
  (pivot tüketicisi).

### Pivot değişikliği

- `engine/pivots/compare.ts` → `widgets/use-category-chart-option`,
  `widgets/KpiCard`, `widgets/CompareTableWidget`,
  `features/export/compare-table-registry`,
  `features/export/DashboardPdfButton`,
  `engine/excel/chart-data-sheet`.
- `engine/pivots/breakdown.ts` → `widgets/use-category-chart-option`,
  `engine/excel/chart-data-sheet`.

### Worker API değişikliği

- `workers/api.ts:QueryWorkerApi` → `worker-client.ts` (re-export
  edilen `workers/query.worker`'dan import eder),
  `useQueryResult.ts`, `compare-config-store`,
  `features/upload/use-upload-handler`, `Save/LoadButtons`,
  `Excel/PdfExportButton`.

### Worker iç yapı değişikliği

- `workers/file-ingest.ts` → `workers/api.ts` (loadFile,
  applyColumnOverrides path'leri).
- `workers/cache.ts` → `workers/api.ts` (her RPC tüketir);
  `lruInvalidateCompare` `compare-config-store` üzerinden de
  tetiklenir.
- `workers/duckdb-handles.ts` → tek tüketici `workers/api.ts`.

### Excel export değişikliği

- `engine/excel/helpers.ts` → 3 sheet writer + `build-export-workbook`.
- `engine/excel/types.ts` → `build-export-workbook` re-export +
  `workers/api.ts` (`exportFilteredRows` request shape).
- `engine/excel/chart-data-sheet.ts` → en zengin alt-modül;
  compare/breakdown branch'i pivot davranışına bağlı.

### Persistence şema değişikliği

- `config-db.ts` versiyon bumpı → her okuyan store
  (widgets-store, pinned-filters-store, vb.) ve `features/save-load/`
  güncellenmeli. **Eski versiyon migration'ı eklenmeli**, R-9'da
  oluşturulan migration test paterni'ne yeni case eklenmeli.

### i18n key değişikliği

- `src/i18n/locales/tr/common.json` değişti → en/common.json'ı da
  güncelle, yoksa `tests/unit/i18n.test.ts` kırar.

### Theme değişikliği

- `themes/tokens.css` (CSS) — sadece görsel.
- `themes/theme-config.ts:CHART_PALETTES` — `useEChartsInstance`
  doğrudan tüketir.

### Filter mantığı değişikliği

- `lib/merge-drilldown.ts` → `filters-store.addFilter`.
- `store/filters-store.ts` actions → 6 tüketici (FilterBar,
  PinnedFilterBar, App, ExcelExportButton, DashboardPdfButton,
  WidgetSettingsRightPanel).

### Yeni widget türü ekleme

1. `types/widget.ts:WidgetKind` union'ına ekle.
2. `engine/widget-spec.ts:buildSpec` içinde gerekirse yeni dal.
3. `widgets/` altında yeni komponent.
4. `features/dashboard/Widget.tsx:RENDERERS` table'ına yeni entry
   ekle — exhaustive Record sayesinde unutursan compile error verir.
5. `features/query-builder/QueryBuilderForm.tsx:ALL_KIND_OPTIONS`
   güncelle.
6. `features/dashboard/default-layouts.ts:zoneDims` boyut tanımla.
7. `engine/excel/chart-data-sheet.ts` ve `DashboardPdfButton`
   render dalı (gerekiyorsa).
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
çalışır. 50 mount/unmount cycle sonrası heap snapshot ile test et.

### 7.2 BigInt boundary

DuckDB BIGINT → Comlink → bigint. Phase 13 öncesi bigint→number
loop'u 5 yerde inline'dı. R-2'de `workers/arrow-utils.ts`'e
çıkarıldı:
- `toJsRow(row)` — QueryResult path'leri (executeQuery,
  executeCompareQuery, export-widget query).
- `toJsRowSafe(row)` — preview path'inde bigint→string (Comlink
  structured-clone edge-case için).

`>2^53` aşan sayılar precision kaybeder; pratik datasetlerde nadir.

### 7.3 Dexie migration

Phase 13'te v0→v11 migration zinciri kapsamlı test edildi
(`config-db.test.ts`, R-9). Yeni versiyon eklenirken aynı test
patern'i ile fresh-install + en az bir intermediate upgrade
testi eklemek zorunlu.

### 7.4 Compare-mode SQL'de LIMIT

`buildCompareSql` deliberately LIMIT'i atlıyor. Top-N kapatmak
periyot karşılaştırmasını bozar. Client-side `truncatePivot`
üzerinden yapılıyor (`engine/pivots/compare.ts`).

### 7.5 Compare-mode cache invalidation

Compare config silinince yalnızca `compare:${source}:` prefix'li
cache entry'leri düşer (`lruInvalidateCompare`, R-20).
Normal-mode dashboard sıcak kalır. Mode toggle'ı ucuz.

### 7.6 Worker spawn + COOP/COEP

DuckDB-WASM `eh` bundle SharedArrayBuffer gerektirir → COOP/COEP
header'ları zorunlu. GitHub Pages bunları set edemediğinden
`public/coi-serviceworker.js` shim'i devreye girer.

### 7.7 Vite alias

`html2canvas` `lib/html2canvas-stub.ts`'e alias'lı. jsPDF bunu
unconditional import ediyor ama biz `doc.html()` çağırmıyoruz —
stub çağrılırsa fırlatır.

### 7.8 IndexedDB key collision

`layoutKey(datasetId, mode)` separator `|`. `makeTableName`
identifier'a `|` izin vermediğinden collision pratikte imkânsız.

### 7.9 Pano persistence

Pano kalıcı ama:
- Filter state **session-state**, persist edilmez (R-8 sonrası
  `filters-store`'da).
- Drilldown history **session-state**.
- Table column visibility **session-state**.
- Theme + locale + mode + dashboardName preferences'a yazılır.

### 7.10 Widget mode geçişi

`Widget` config'i hem `datasetId` hem `mode` taşır. Mode flip
edildiğinde `widgets-store.loadForDataset` `[datasetId+mode]` index'i
ile yeni mod'un widget'larını çeker.

### 7.11 μs epoch from DuckDB

DuckDB-WASM bazı build'lerde TIMESTAMP değerlerini mikrosaniye olarak
döndürüyor. `engine/excel/helpers.ts:coerceToDate` `> 1e14` ise
1000'e böler (R-3 fix). Önceki versiyonda Excel hücreleri yıl
50000+ değerler taşıyordu.

### 7.12 Cross-store reset

`dataset-store` lifecycle event'leri (`addDataset`,
`setActiveDataset`, `removeDataset`, `clearAll`, `applyOverrides`)
filter state'i temizlemek için `useFiltersStore.getState().reset()`
çağırır. Bu cross-store coordination yeni store eklendiğinde
hatırlanmalı.

---

## 8. Performans karakteristikleri

| Metrik | Hedef | Mevcut durum |
|---|---|---|
| 100k satır filter response | < 200ms | ✅ (D-020 spec'ten) |
| 100k satır FPS | 60 | ✅ |
| FCP | < 1.5s | ✅ (vendor chunk splitting) |
| Memory | < 250MB / 100k | ✅ |
| Worker query LRU | 64 entry | ⚠️ ölçülmemiş hit-rate |
| Profile query | < 1s / 30-col | ⚠️ N+1 paterni (R-10 ertelendi) |

Dev panel (`?dev=1`) FPS + p95 + heap canlı gözlemlemek için.

---

## 9. Brief uyum kontrol listesi

Brief §6 "Definition of done":

| Kriter | Durum |
|---|---|
| 100k satır load + filter + agg donmasız | ✅ |
| Network panel boş (normal kullanım) | ✅ (PDF font fetch same-origin / D-030) |
| 4 tema, anlık geçiş | ✅ |
| Config export/import + smart mapping | ✅ |
| 10 dk aktif kullanım sonrası memory leak yok | ⚠️ ölçülmemiş |
| Lighthouse Perf > 90, A11y > 95 | ⚠️ ölçülmemiş |
| Full keyboard navigation | ✅ kısmi (focus-trap, skip-to-content) |
| Worker crash recovery | ✅ (crash-tracker, 3-in-10s poison) |
| IndexedDB quota overflow flow | ✅ (D-027) |
| TS strict zero error | ✅ |
| Brief 300-satır per file kuralı | 🟡 Phase 13'te 5 dosya altına çekildi (App, build-export-workbook, query.worker, BarChart, LineChart). Kalan 11 dosya (WidgetSettingsRightPanel, QueryBuilderForm, DashboardPdfButton, MapEditor, ImportReviewModal, CompareConfigPanel, DataTable, ExcelExportButton, import-config, PieChart, vb.) hâlâ ihlal ediyor — R-5 ertelendi. |

---

## 10. İlgili kaynaklar

- `PROJECT_BRIEF.md` — ürün vizyonu + hard kısıtlar (mutlak okuma).
- `CLAUDE.md` — kısa çalışma kuralları (auto-load).
- `docs/DECISIONS.md` — D-001 ile başlayan ADR-lite log.
- `docs/SESSION_STATE.md` — son oturum sonu durumu.
- `docs/phases/` — Phase 1-13 plan + report dokümanları.
  - `13-plan.md` + `13-report.md` — audit revizyonları, hangi
    hedefler indi/erteleniyor ve neden.
- `docs/audit/` — denetim çıktıları (index, findings, summary,
  revision-targets). Phase 13 öncesi yazıldı; `03-revision-targets.md`
  R-1..R-24 numaralandırması bu doküman boyunca referans alınır.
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
3. `workers/file-ingest.ts:DATE_FORMATS` array'i.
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

1. `engine/export-sql.ts` zaten projection üretebiliyor.
2. Worker'da yeni RPC: `exportCsv(req)` — `workers/api.ts`'ye ekle,
   `buildExportSql` çağırıp sonuçları CSV stringe çevir.
3. UI: `features/export/CsvExportButton.tsx` ekle.
4. App sidebar'a sub-panel butonu olarak ekle.
5. Test: `tests/unit/csv-export.test.ts`.

### Yeni bir worker RPC eklemek

1. `workers/api.ts:QueryWorkerApi` tipine method imzasını ekle.
2. Aynı dosyada `api: QueryWorkerApi` const'una implementation ekle
   — `ensureDuckDb` + ilgili `engine/`/`file-ingest`/`cache`
   helper'larını çağırarak.
3. Comlink wrapped tip `worker-client.ts` üzerinden otomatik olarak
   yeni method'u görür.
4. Çağıran taraf typed proxy üzerinden direkt kullanır.

### Cross-store reset ihtiyacı çıktığında

Yeni bir store ekleniyor ve dataset değişiminde sıfırlanması
gerekiyorsa:

1. Store'a `reset()` action ekle.
2. `store/dataset-store.ts:resetFilters` patern'ine benzer şekilde
   yeni helper veya inline `useNewStore.getState().reset()` çağrısı
   ekle (`addDataset`, `setActiveDataset`, `removeDataset`,
   `clearAll`, `applyOverrides` hook'larına).
