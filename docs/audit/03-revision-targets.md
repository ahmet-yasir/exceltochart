# Revize Hedefleri — Öncelikli Liste

> `01-findings.md`'nin sentezi. Yalnızca **revizyon değerli** dosya/modüller
> gerekçeleriyle. Her hedef: **dosya**, **bulgu özeti**, **önerilen
> aksiyon**, **etki düzeyi**, **tahmini iş gücü** (saat).

Sıralama: öncelik (kritik → önemli → küçük). Her grup içinde dosya-grup
bağımlılığı dikkate alındı; "A'yı çözmeden B'ye geçilmez" durumlarda öne
çekildi.

---

## P0 — Kritik (1 madde)

### R-1. BarChart ↔ LineChart duplikasyonu

- **Dosyalar**: `src/widgets/BarChart.tsx`, `src/widgets/LineChart.tsx`
- **Bulgu**: ~%85 birebir aynı kod; layout/legend/breakdown/compare
  mantığı iki yerde sürdürülüyor.
- **Aksiyon**:
  1. `src/widgets/use-category-chart-option.ts` hook'u oluştur —
     `(spec, options, theme, dateBucket, breakdownBy, primaryLimit,
     kind: 'bar'|'line', seriesNames)` alır, `EChartsCoreOption` döner.
  2. `BarChartWidget` ve `LineChartWidget` shell'leri sadece prop alıp
     hook'a iletir + `WidgetContainer` sarmalına yerleştirir.
  3. Bar'a özel `showBarLabels`, Line'a özel `smooth` parametreleri
     hook'a flag olarak verilir; series üretimi içerde dallanır.
  4. Test: mevcut bar/line testleri yeşil kalmalı.
- **Etki**: ⚠️ kritik. ~400 satır azalma, tek nokta tutarlılığı.
- **Tahmin**: 3-4 saat.

---

## P1 — Önemli (yaklaşık önem sırasıyla)

### R-2. `query.worker.ts` parçalama

- **Dosya**: `src/workers/query.worker.ts` (938 satır)
- **Bulgu**: Brief §7'nin 300-satır kuralını 3× aşıyor + tableName SQL'e
  escId'siz gömülüyor + dangling JSDoc + tekrarlı Arrow→JS dönüşümü.
- **Aksiyon**:
  1. Üç modüle böl: `worker/file-ingest.ts` (CSV/XLSX alım + typed
     view), `worker/query-cache.ts` (LRU + metrics), `worker/api.ts`
     (Comlink RPC yüzeyi). `query.worker.ts` minimal `expose(api)`
     bootstrap'i tutsun.
  2. Tüm `\`"${tableName}"\`` interpolasyonlarını `escId(tableName)` ile
     değiştir.
  3. `toJsRow(arrowRow)` helper'ını çıkar — 5+ yerden tek yere indir.
  4. Dangling JSDoc blokları + boş satırları temizle.
- **Etki**: ⚠️ önemli. Brief uyumu + güvenlik + okunabilirlik.
- **Tahmin**: 4-6 saat.

### R-3. `build-export-workbook.ts` parçalama + epoch fix

- **Dosya**: `src/engine/build-export-workbook.ts` (789 satır)
- **Bulgu**: 300-satır + 50-satır fonksiyon ihlali + mikrosaniye epoch
  riski + katman ihlali (`features/`'a bağımlılık).
- **Aksiyon**:
  1. Üç modül: `engine/excel/table-sheet.ts`, `engine/excel/chart-data-sheet.ts`,
     `engine/excel/chart-images-sheet.ts`. Ortak `engine/excel/helpers.ts`
     (`autoColumnWidth`, `applyTableBorders`, `coerceToDate`, `toCellValue`,
     `pickInlineNumericFmt`).
  2. `coerceToDate` mikrosaniye guard'ı: `value > 1e14 ? new Date(value/1000) : …`.
  3. Pivot fonksiyonlarını `engine/pivots/` altına taşı, `features/`
     üzerinden değil oradan import et.
- **Etki**: ⚠️ önemli. Veri-doğruluk + katman temizliği.
- **Tahmin**: 5-7 saat.

### R-4. SQL helper duplikasyonunu DRY et

- **Dosyalar**: `src/engine/{column-overrides,value-transforms,distinct-values,profiler}.ts`
- **Bulgu**: `escId`/`escStr` 4 yerde kopya.
- **Aksiyon**:
  1. `sql-utils.ts`'ye `escStr` ekle (zaten `escVal` var).
  2. Tüm dosyaları `import { escId, escStr } from './sql-utils'` ile
     güncelle.
  3. `// Duplicated from the worker — keep in sync` yorumlarını sil.
- **Etki**: 🔧 önemli. Tek nokta tutarlılığı + brief'in DRY iması.
- **Tahmin**: 30 dakika.

### R-5. Modal/Form devasa dosyaları parçala

- **Dosyalar**: `WidgetSettingsModal.tsx` (750), `QueryBuilderModal.tsx`
  (737), `DashboardPdfButton.tsx` (639), `MapEditor.tsx` (461),
  `ImportReviewModal.tsx` (419), `CompareConfigPanel.tsx` (408),
  `DataTable.tsx` (455), `ExcelExportButton.tsx` (344),
  `import-config.ts` (343), `PieChart.tsx` (307), `BarChart.tsx` (301),
  `App.tsx` (566)
- **Bulgu**: Hepsi 300-satır kuralı ihlal ediyor.
- **Aksiyon**: Dosya başına natural-split önerileri 01-findings.md'de.
  En öncelikli: WidgetSettingsModal + QueryBuilderModal (her biri 5
  alt-form'a bölünebilir). En düşük öncelikli: PieChart ve BarChart (R-1
  hook'u sonrası shrinks).
- **Etki**: ⚠️ önemli. Bakım kolaylığı.
- **Tahmin**: 12-20 saat (dosya başına 1-2 saat).

### R-6. `App.tsx` parçalama + lifecycle hook

- **Dosya**: `src/app/App.tsx` (566)
- **Bulgu**: Üç sorumluluk + kırılgan dep array yorumları.
- **Aksiyon**:
  1. `CompareBanner.tsx` — compare-mode banner.
  2. `DashboardNameInput.tsx` — inline editor.
  3. `useDashboardLifecycle()` hook'una iki ana effect'i taşı; Zustand
     `subscribeWithSelector` veya `useShallow` kullanarak dep array'i
     sağlamlaştır.
- **Etki**: ⚠️ önemli.
- **Tahmin**: 3-4 saat.

### R-7. Upload duplikasyonu

- **Dosyalar**: `src/features/upload/UploadButton.tsx`, `UploadDropZone.tsx`
- **Bulgu**: `handleFiles` mantığı (~50 satır) ikisinde birebir aynı.
- **Aksiyon**: `useUploadHandler()` hook'u — storage block + status set
  + addDataset + dashboardName rehydration + profileDataset zinciri +
  refreshStorage. İki component'i hook'tan kullansın.
- **Etki**: ⚠️ önemli.
- **Tahmin**: 1-2 saat.

### R-8. Dataset store sorumluluk ayırma

- **Dosya**: `src/store/dataset-store.ts`
- **Bulgu**: Registry + filter + drilldown history aynı store'da;
  `addFilter` 40+ satır.
- **Aksiyon**:
  1. `useFiltersStore` ayır — filters + drilldownHistory + addFilter +
     removeFilter + clearFilters + undoDrilldown.
  2. `mergeDrilldown(existing, new): FilterExpression` pure helper'ı
     çıkar, ayrı test et.
  3. `dataset-store` kalan kısmı sade registry olur.
- **Etki**: ⚠️ önemli.
- **Tahmin**: 3 saat.

### R-9. Config-db migration testleri

- **Dosya**: `src/persistence/config-db.ts` + `tests/unit/config-db.test.ts` (yeni)
- **Bulgu**: 11 versiyonlu migration zinciri test edilmemiş.
- **Aksiyon**:
  1. Fresh-install testi (v0 → v11 doğrudan).
  2. v6 → v11 upgrade testi (backup/drop/restore path'i).
  3. Bozuk v7 → v11 recovery testi.
  4. fake-indexeddb veya jsdom IndexedDB ile çalışacak.
- **Etki**: ⚠️ önemli. Veri-koruma yolu.
- **Tahmin**: 4-5 saat.

### R-10. Engine N+1 sorgu paterni

- **Dosya**: `src/engine/profiler.ts`
- **Bulgu**: Her sütun için ayrı `distinctValues` query (N round-trip).
- **Aksiyon**: Tek CTE içinde `UNION ALL`'lı top-N query. Önce ölç
  (brief §7 "benchmark before committing"); fayda < 50ms ise vazgeç.
- **Etki**: 🔧 önemli (büyük sütunlu dataset'lerde).
- **Tahmin**: 2-3 saat (ölçüm dahil).

### R-11. `categoryKey` + tarih biçimleme DRY

- **Dosyalar**: `src/features/breakdown/category-key.ts`,
  `src/features/compare/pivot.ts`, `src/widgets/DataTable.tsx`,
  `src/widgets/chart-axis-config.ts`
- **Bulgu**: ISO ↔ epoch normalleşme 3-4 yerde duplicate.
- **Aksiyon**:
  1. `src/lib/date-format.ts` modülü oluştur — `categoryKey`,
     `isoFromEpoch`, `formatAxisLabel`, `formatDateLike` (DataTable
     varyantı) hepsini barındır.
  2. Mevcut dosyalar bu modülden import etsin.
- **Etki**: 🔧 önemli.
- **Tahmin**: 2 saat.

### R-12. `useQueryResult` testi + eslint-disable belgelendirme

- **Dosya**: `src/hooks/useQueryResult.ts` + `tests/unit/useQueryResult.test.ts` (yeni)
- **Bulgu**: İki `eslint-disable` + test yok.
- **Aksiyon**:
  1. Hook'u react-testing-library + mock worker ile test et: spec
     change, mode flip, compare config change, reload, worker generation
     bump.
  2. `eslint-disable` yorumlarına "plan to remove: ..." satırı ekle
     veya effect'i `useEffectEvent` ile yeniden yapılandır.
- **Etki**: 🔧 önemli.
- **Tahmin**: 3-4 saat.

### R-13. PapaParse'ı sil veya kullan

- **Dosyalar**: `package.json`, `package-lock.json`
- **Bulgu**: `papaparse@5.4.1` + `@types/papaparse` dep var ama
  src/'da hiç import yok.
- **Aksiyon**: Karar verilmeli — silmek mı yoksa worker'da gerçekten
  kullanmak mı? CSV path'i şu an DuckDB native; PapaParse fayda sağlamıyor.
  Brief ile uyumlu yol: brief'i güncelleyip dep'i sil. (PROJECT_BRIEF.md
  değişikliği için onay gerekli — D-022 patern'i.)
- **Etki**: 🧹 önemli. Bundle 30 kB + lockfile tutarlılığı.
- **Tahmin**: 15 dakika + brief approval.

### R-14. Ölü kod silme (3 modül)

- **Dosyalar**: `src/components/BasicTable.tsx`, `src/components/PrivacyIndicator.tsx`,
  `src/lib/assert.ts` (+ `tests/unit/smoke.test.ts`)
- **Bulgu**: Hiçbir yerden import edilmiyor.
- **Aksiyon**: Sil. `assert.ts` için iki yol: ya sil ya da
  `widget-spec.ts` içindeki `groupBy!` benzeri non-null assertion
  noktalarına `assertDefined` ile değiştir.
- **Etki**: 🧹 önemli. Bundle azalır, dosya envanteri sade.
- **Tahmin**: 1 saat.

### R-15. `main.tsx` veri kaybı riski

- **Dosya**: `src/app/main.tsx`
- **Bulgu**: `ensureConfigDbOpens` Dexie açılırsa hata verirse sessizce
  tüm config'i siliyor.
- **Aksiyon**: Hata yolunda kullanıcıya görünür bildirim (örn. fullscreen
  recovery screen — "veri tabanı bozuldu, geri yükleme için 'Sil ve
  yeniden başla'ya tıklayın"). Tek dokunuşla kullanıcı kabulü gerek.
- **Etki**: ⚠️ önemli. Brief §14 "silence is the failure mode".
- **Tahmin**: 2-3 saat.

### R-16. `applyOverrides` yorum/kod uyumsuzluğu

- **Dosya**: `src/store/dataset-store.ts`
- **Bulgu**: JSDoc "valueGroupings drop" diyor, kod implicit drop yapıyor.
- **Aksiyon**: Açık `delete updated.valueGroupings` veya yorum + helper
  fonksiyon ile niyet netleştir. Test ekle: override sonrası
  valueGroupings null.
- **Etki**: 🔧 önemli.
- **Tahmin**: 30 dakika.

---

## P2 — Önemli ama küçük (kümülatif fayda)

### R-17. Pinned filter slot'larını ortak hook'a çek

- `src/features/filters/pinned/{TextSlot,NumericSlot,DateSlot}.tsx`
- `usePinnedSlot(column, sqlType)` hook'u → her slot kendi UI'sini
  oluştursun, draft state ortak hook'tan gelsin.
- **Tahmin**: 2 saat.

### R-18. Registry pattern duplikasyonu

- `src/features/export/{chart-registry,compare-table-registry}.ts`
- `createRegistry<TEntry>()` generic helper.
- **Tahmin**: 1 saat.

### R-19. Widget dispatch tablosu

- `src/features/dashboard/Widget.tsx`
- `Record<WidgetKind, (props) => JSX>` ile 5-dallı koşul → 1 lookup.
- **Tahmin**: 1 saat.

### R-20. `compare-config-store.clear()` cache invalidation

- Worker'a `invalidateCompareCache(source)` RPC ekle; clear sadece onu
  çağırsın.
- **Tahmin**: 1 saat.

### R-21. `useQueryResult` "no compare config" UX

- "Konfigürasyon seçin" placeholder yerine `data=null + isLoading=false`
  yerine açık empty state.
- **Tahmin**: 1 saat.

### R-22. Yanıltıcı dosya adları

- `ManagePinnedFiltersModal.tsx` → `…Form.tsx`
- `QueryBuilderModal.tsx` → `QueryBuilderForm.tsx`
- `WidgetSettingsModal.tsx` → `WidgetSettingsRightPanel.tsx`
- **Tahmin**: 30 dakika.

### R-23. `papaparse` brief uyumsuzluğu

- R-13 ile birlikte: brief §3'ten "PapaParse" satırını çıkar veya gerçek
  kullanım yolu ekle.

### R-24. Silent catch'lere log ekle

- `compare-config-store`, `migration restore`, vs. catch bloklarına
  `console.warn` ekle.
- **Tahmin**: 30 dakika.

---

## P3 — Küçük / Kümülatif (paket halinde 1 sprint)

Aşağıdakiler tek bir "polish PR"da toplanabilir:

- `widget-spec.isTimeAxis ?: hasBreakdown ?: …` ternary birleştirme
- `widgets-store.buildDefaultWidgets`'ı `features/dashboard`'a taşıma
- `LanguageSwitcher startsWith('en')` `SUPPORTED_LOCALES` ile sağlamlaştır
- `LOCALE_STORAGE_KEY` ölü export'u sil
- `THEME_LIST.label` ölü field
- `migrateLegacyKinds` once-flag
- `_resetWorkerClientForTests` underscore prefix → test-utils
- `Number.isInteger ? '#,##0' : '#,##0.##'` helper'a al
- `applyTableBorders` ↔ `applyTableBordersRange` birleştirme
- Test dosyalarının >250 satır olanlarını böl
- `widgets-store: raw: string = w.kind` proper legacy union
- Dep versiyon karışıklığı pinleme

**Tahmin**: Toplam 4-6 saat.

---

## Önerilen sıra

1. **Hafta 1**: R-1 (BarChart/LineChart), R-7 (Upload), R-4 (SQL helper DRY),
   R-14 (ölü kod), R-11 (date-format helper) — toplam ~10 saat, görünür
   kazanç yüksek.
2. **Hafta 2**: R-2 (worker parçalama), R-3 (export-workbook + epoch),
   R-9 (config-db testleri) — toplam ~15 saat, veri-doğruluk.
3. **Hafta 3**: R-5 modaller (`WidgetSettingsModal` + `QueryBuilderModal`
   + 2-3 diğeri), R-6 (App.tsx), R-8 (dataset-store split) — ~12-15 saat.
4. **Hafta 4**: R-10 (profiler), R-12 (useQueryResult testi), R-13/R-23
   (papaparse), R-15 (main.tsx UX), R-16 (applyOverrides), R-17 ila R-22
   (küçük refaktörler) + P3 paketi — ~10 saat.

**Toplam tahmin**: ~50 saat tam denetim revizyonu (yaklaşık 1 ay
yarı zamanlı).

---

## Risk uyarıları

- **R-1** ve **R-2** karşılıklı bağımsız ama ikisi de yapılmadan bu
  dosyalardaki bir bug fixe iki ayrı PR atmak zorunda kalırsınız.
- **R-9** olmadan **R-2** içindeki worker parçalama veri-doğruluk testi
  olmaksızın yapılırsa Dexie migration zinciri test korumasız kalır.
- **R-15** kullanıcı veri kaybı hakkında — düşük olasılık ama yüksek
  şiddetli. Mümkünse erken yapılmalı.
- Her büyük refaktör öncesi: `npm run typecheck && npm test &&
  npm run lint && npm run build`. Brief §11.3 testing discipline gereği.
