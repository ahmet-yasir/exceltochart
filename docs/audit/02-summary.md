# Denetim Özeti — Kategorize Bulgular

> Üç ana kategori (⚠️ sorun riski, 🔧 verimlilik, 🧹 temizlik) ve üç etki
> düzeyi (kritik / önemli / küçük). Tek satırlık özet + detay için
> `01-findings.md` referansı.

## Genel sayım

| Kategori | Kritik | Önemli | Küçük | Toplam |
|---|---:|---:|---:|---:|
| ⚠️ Sorun riski | 1 | 13 | 3 | **17** |
| 🔧 Verimlilik / iyileştirme | 0 | 15 | 22 | **37** |
| 🧹 Temizlik / ölü kod | 0 | 8 | 14 | **22** |
| **Toplam** | **1** | **36** | **39** | **76** |

Kritik bulgu = 1 (`BarChart` ↔ `LineChart` duplikasyonu). Diğer her
şey aşamalı revizyon yoluyla giderilebilir.

---

## ⚠️ Sorun riski

### Kritik

1. **BarChart.tsx ↔ LineChart.tsx duplikasyonu** *(widgets)* — ~%85
   birebir aynı kod. Layout/legend/breakdown/compare mantığının iki yerde
   sürdürülmesi tek hata noktasının çift onarımını zorunlu kılıyor.
   Tek hook'a (`useCategoryChartOption`) çıkarılmalı.

### Önemli

2. **`query.worker.ts` 938 satır** *(workers)* — Brief §7'nin 300-satır
   kuralını 3× aşıyor. Dosya alımı + tip çıkarımı + sorgu + RPC tek
   modülde.
3. **`tableName` SQL'de escId kullanmadan template-literal ile gömülüyor**
   *(workers)* — `makeTableName` koruyor ama dolaylı güvenlik. `escId`
   zaten mevcut, kullanılmalı.
4. **11 versiyonlu Dexie migration zincirinin testi yok** *(persistence)* —
   en kritik veri-koruma yolu, davranış-seviyesi test yok.
5. **`dataset-store.ts` üç farklı endişe** *(store)* — registry + filter
   listesi + drilldown history aynı store'da, `addFilter` ~40 satırlık
   merge mantığı.
6. **`applyOverrides` yorumla uyumsuz davranış** *(store)* — JSDoc
   "valueGroupings drop" diyor, kod implicit drop yapıyor.
7. **`build-export-workbook.ts` 789 satır + 50-satır fonksiyon ihlali**
   *(engine)*.
8. **`coerceToDate` mikrosaniye epoch riski** *(engine)* — DuckDB-WASM
   bazı sürümlerde TIMESTAMP'i μs olarak döndürür; `new Date(Number(v))`
   doğrudan çağrısı çağ-aşırı tarihler üretiyor.
9. **Engine `features/` katmanına bağımlı** *(engine)* —
   `build-export-workbook.ts` `features/compare/pivot` ve
   `features/breakdown/pivot`'i import ediyor. Katman ihlali.
10. **`profiler.ts` N+1 sorgu paterni** *(engine)* — Her sütun için ayrı
    DuckDB query atıyor.
11. **`UploadButton` ↔ `UploadDropZone` ciddi duplikasyon** *(features)*
    — `handleFiles` mantığı (~50 satır) ikisinde aynı.
12. **300-satır kuralı ihlali**: `WidgetSettingsModal.tsx` (750),
    `QueryBuilderModal.tsx` (737), `DashboardPdfButton.tsx` (639),
    `App.tsx` (566), `MapEditor.tsx` (461), `DataTable.tsx` (455),
    `ImportReviewModal.tsx` (419), `CompareConfigPanel.tsx` (408),
    `ExcelExportButton.tsx` (344), `import-config.ts` (343), `PieChart.tsx`
    (307), `BarChart.tsx` (301).
13. **`useQueryResult` iki `eslint-disable react-hooks/exhaustive-deps`**
    *(hooks)* — Brief §7 "plan to remove" şartını karşılamıyor.
14. **`ensureConfigDbOpens` sessiz veri kaybı riski** *(app/main)* — Dexie
    schema bozulursa kullanıcıya sormadan tüm config'i siliyor.

### Küçük

15. **`sql-utils.escVal` tip-güvensiz** — caller cast'lerine güveniyor.
16. **`value-transforms.trLower` ↔ `trLowerJs` paralel implementasyon** —
    iki tarafı senkron tutmak zorunlu, kapsam test yetersiz olabilir.
17. **Test boşlukları** — `config-db`, `dataset-store`, `useQueryResult`,
    `query.worker` entegrasyon testi yok.

---

## 🔧 Verimlilik / iyileştirme

### Önemli (refaktör fayda/maliyet pozitif)

1. **`escId` / `escStr` 4 yerde duplicate** — `sql-utils.ts` kanonik
   ama `column-overrides.ts`, `value-transforms.ts`, `distinct-values.ts`,
   `profiler.ts` kendi kopyalarını taşıyor. Tek noktada toplanmalı.
2. **Arrow→JS bigint dönüşümü 5+ yerde tekrar** *(worker)* — `toJsRow`
   helper'ı DRY eder.
3. **`buildSql` ↔ `buildCompareSql` paralel iskelet** — `SELECT/FROM/
   WHERE/GROUP BY/ORDER BY` montaj mantığı %70 aynı; ortak helper.
4. **`DATE_PARSERS` (column-overrides) ↔ `DATE_FORMATS` (worker)** — aynı
   format desteği iki yerde tutuluyor.
5. **`categoryKey` + `isoFromEpoch` duplikasyonu** —
   `features/compare/pivot.ts` ile `features/breakdown/category-key.ts`
   birebir aynı; biri diğerini import etmeli.
6. **`Number.isInteger(v) ? '#,##0' : '#,##0.##'` 5+ kez tekrarlanıyor**
   *(build-export-workbook)* — helper olmalı.
7. **Tarih biçimleme üç yerde** — `widgets/chart-axis-config.ts:formatAxisLabel`,
   `widgets/DataTable.tsx:formatDateLike`, `features/compare/pivot.ts:isoFromEpoch`.
   Ortak `date-format.ts` modülü.
8. **`dataset-store.applyOverrides`'da `addFilter` cross-filter mantığı**
   — pure helper'a (`mergeDrilldown`) çekilince test edilebilir hâle gelir.
9. **`Widget.tsx` 5'li dispatch zinciri** — `Record<WidgetKind, …>` tablosu
   ile DRY edilebilir.
10. **`chart-registry.ts` ↔ `compare-table-registry.ts` paralel pattern**
    — generic `createRegistry<TEntry>()` helper'ı.
11. **`TextSlot`/`NumericSlot`/`DateSlot` üç benzer iskelet** *(filters)*
    — ortak `usePinnedSlot(column)` hook'una çıkarılabilir.
12. **`compare-config-store.clear()` cache invalidation çok geniş** —
    normal-mode cache'i de düşürüyor. Worker'a `invalidateCompareCache(source)`
    eklenebilir.
13. **`widgets-store.buildDefaultWidgets` store içinde** — `features/dashboard`
    altına taşınmalı.
14. **`ui-store` mutual-exclusion garantisi tip seviyesinde değil** —
    `activeNav` ↔ `widgetSettingsTarget` discriminated union ile çözülür.
15. **`SaveLoadButtons.handleImported` uzun** — `applyImportedOverrides`
    helper'ına çekilebilir.

### Küçük

16. **`spec-hash.ts` FNV-1a 32-bit** — LRU 64 için yeterli, belgelendirme eki.
17. **`widget-spec.ts` ternary chain** — `isTimeAxis ?: hasBreakdown ?: …`
    iki dalı aynı sort, birleştirilebilir.
18. **`NUMERIC_SQL_TYPES.some(includes)` substring kontrolü** — yanlış-pozitif
    açık; `startsWith`/Set + tam eşleşme daha sağlam.
19. **`worker-client.handleCrash` event'i kullanmıyor** — operatör için
    log faydası.
20. **`compare-bounds` Date helper'ları** — kod biraz tekrarlı; mantık doğru.
21. **`distinct-values.ts` `Math.max(1, Math.floor(limit))`** — NaN
    guard'ı yok.
22. **`pinned-filters-store.isEmptyDraft`** — operator-bazlı dallanma
    daha map-driven hâle getirilebilir.
23. **`migrateLegacyKinds` her loadForDataset'te çalışıyor** — bir kerelik
    işaretleme ile by-pass.
24. **`widgets-store: raw: string = w.kind` tip bypass** — proper legacy
    union.
25. **`LanguageSwitcher startsWith('en')` ikili default'a düşüyor** —
    `SUPPORTED_LOCALES` ile bul-yoksa-default.
26. **`useEChartsInstance` init useEffect `[]` dep array** — yorum yeterli.
27. **`build-sql.formatSqlForDisplay` regex'i veri-bağımlı** — projection
    içinde literal `LIMIT`/`WHERE` kelimesi kırar, yorum eksik.
28. **`useFocusTrap` `queueMicrotask` ile focus shift** — temiz.
29. **`storage-estimate` `formatBytes` 100+ üzeri tek ondalık** — UI
    sorun yok.
30. **`tests/unit` dosyalarının çoğu >250 satır** — `describe` blokları
    altında bölünebilir.
31. **`DashboardNameInput` `App.tsx` içinde inline** — ayrı dosya.
32. **`MapEditor` `fallback`/`otherLabel` UI satırları kaldırılmış**
    *(value-groupings)*. Persisted shape kalıyor; geçici tutarlı.
33. **`compare/CompareConfigPanel` `useDateColumnYears(...)` hook**
    — yeniden kullanılır + cache.
34. **`PieChart.readBadgeColors` her render'da `getComputedStyle`** —
    `useMemo([theme])`.
35. **Test dosyaları `>250` satırı geçenler** — sınıf bazlı bölünebilir.
36. **`buildSampleValuesSql` her sütun için ayrı sorgu** — tek CTE birleştirme.
37. **`compare-config-store.clear()` worker invalidate**.

---

## 🧹 Temizlik / kullanılmayan kod

### Önemli

1. **`src/components/BasicTable.tsx` ölü dosya** — hiçbir yerden import
   edilmiyor. Phase 1 preview tablosuydu; Phase 3'te DataTable ile
   değişti.
2. **`src/components/PrivacyIndicator.tsx` ölü dosya** — Sidebar inline
   kilit butonunu kendi render ediyor; ayrı componenti çağıran yok.
3. **`src/lib/assert.ts` ölü modül (prod-wise)** — sadece kendi smoke
   test'i import ediyor; production kodunda hiç kullanılmıyor. Ya silinmeli
   ya da invariant noktalarına serpiştirilmeli (`widget-spec.ts`'in
   `groupBy!` non-null assertion'ları doğal aday).
4. **`papaparse` + `@types/papaparse` ölü dependency** — brief'te tech
   stack içinde ama `src/` içinde hiç import edilmiyor. CSV path'i
   DuckDB native `read_csv_auto`'su üzerinden gidiyor. Brief ile gerçek
   durum uyumsuz.
5. **`query.worker.ts` dangling JSDoc blokları** — satır 103-107 ve
   144-152 arası kullanılmayan/silinen fonksiyondan kalmış yorumlar.
6. **`ManagePinnedFiltersModal.tsx` dosya adı yanıltıcı** — export
   `ManagePinnedFiltersForm`. Phase 11'de modal sidebar paneline taşındı,
   dosya yeniden adlandırılmadı.
7. **`QueryBuilderModal.tsx` + `WidgetSettingsModal.tsx` benzer hata** —
   içerideki export `…Form` / `…RightPanel`, dosya adı eski.
8. **Migration silent catch'leri** *(config-db, dataset-store, compare-config-store)*
   — log yok; production'da debug zorlaşıyor.

### Küçük

9. **`html2canvas-stub.ts` Vite alias üzerinden tüketiliyor** — grep
   boş, ama niyetli stub (brief §14). Bulgu değil.
10. **`STORAGE_KEY` / `LOCALE_STORAGE_KEY` ölü export** *(i18n)* —
    `'i18n.locale'` sabiti tanımlı ama brief gereği localStorage
    kullanılmıyor. Silinebilir.
11. **`smoke.test.ts`** — sadece `assert/assertDefined`'i test ediyor;
    bunlar prod'da kullanılmadığı için test de eşlik düşüyor.
12. **`THEME_LIST.label` field kullanılmıyor** — UI `t(...)` ile
    çeviriyor; data'daki label ölü field.
13. **`_resetWorkerClientForTests` underscore prefix** — prod bundle'da
    sızıyor; test-utils ayrı dosyaya çekilebilir.
14. **`underscore-prefix unused destructure pattern`** — `_drop`,
    `_prevGroupings` yerine genel `omit` helper'ı.
15. **`dangling 'rest' field için dataset-store** — TS strict'in
    `exactOptionalPropertyTypes` ile uyumlu olsun diye yapılmış geçici
    çözüm.
16. **`compare/pivot.ts` içinde inline `categoryKey` kopyası** — bkz.
    önemli #5 (verimlilik).
17. **`dep versiyon karışıklığı package.json`** — bazı caret bazı sabit.
18. **`build-export-workbook.applyTableBorders` ↔ `applyTableBordersRange`**
    — biri diğerinin özel hâli.
19. **Boş satırlar `query.worker.ts:271-272`**.
20. **`underscore prefix unused destructure`** — bkz. #14.
21. **`_resetRegistryForTests` / `_resetCompareTableRegistryForTests`
    duplicate pattern**.
22. **D-016 placeholder yorumu `FilterBar.tsx`** — drill-down disabled,
    yorum bilinçli.

---

## Modüller arası etkileşim notları

- **Engine ↔ Worker**: `query.worker.ts` `engine/`'in tüm SQL builder /
  pivot fonksiyonlarını tüketiyor. `WorkerApi` tipi `worker-client.ts`
  tarafından re-export ediliyor → tip değişikliği iki tarafı zincirler.
- **Engine ↔ Features**: ⚠️ ters bağımlılık —
  `engine/build-export-workbook.ts` `features/compare/pivot` +
  `features/breakdown/pivot`'i import ediyor. Bunlar `engine/`'a
  taşınmalı veya yeni bir `pivots/` ortak modülü oluşturulmalı.
- **Store ↔ Engine**: `compare-config-store` → `worker-client` → worker'ın
  cache invalidasyonunu tetikliyor; doğru.
- **Store ↔ Persistence**: dataset-store dışındaki tüm store'lar Dexie'ye
  fire-and-forget yazıyor (silent catch). Migration hatası bir gün
  sessiz kalır.
- **Widgets ↔ Engine**: chart widget'ları `buildSpec` + `useQueryResult`
  + `useEChartsInstance` üçlüsünü kullanır. `widget-spec.ts` UI ↔ worker
  sözleşmesi.
- **Widgets ↔ Features**: chart widget'ları `features/compare/pivot` +
  `features/breakdown/pivot`'i tüketiyor; bu OK (yukarı doğru bağımlılık).
- **Features ↔ App**: App.tsx tüm feature root'larını koordine ediyor;
  566 satıra şişti.
- **i18n bağımlılığı**: i18n keyleri kod içindeki sabitlerle uyumlu
  olmalı; `tests/unit/i18n.test.ts` katalog tutarlılığını koruyor (iyi).
