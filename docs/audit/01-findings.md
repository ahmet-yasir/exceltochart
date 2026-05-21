# Bulgular — Dosya Bazında Denetim

> Bu belge tüm kaynak, test ve config dosyaları için bulguları kayıt eder.
> Lejant: ⚠️ **Sorun riski**, 🔧 **İyileştirme / verimlilik**, 🧹 **Temizlik
> / kullanılmayan kod**, 🔗 **Etkileşim notu** (modüller arası).
> Kod değişikliği yapılmaz; sadece kayıt tutulur.

Her dosya başlığı `### path` formundadır. Bulgu yoksa kısa **Temiz** notu
düşülür. Etki düzeyi her bulgunun yanında parantez içinde verilir:
*(kritik / önemli / küçük)*.

---

## Engine + Worker katmanı

### src/workers/query.worker.ts

- ⚠️ **Brief 300-satır kuralı ihlali** *(önemli)*: 938 satır. Brief §7
  açıkça `< 300` diyor. Üç doğal modüle bölünebilir: (i) **dosya
  alımı + tip çıkarımı** (`insertCsvAsTable`, `insertXlsxChunked`,
  `prepareXlsx`, `buildCsvRow`, `sheetRowsToCsv`, `ensureUtf8`,
  `createTypedView`, `buildTypeProbes`), (ii) **sorgu + cache**
  (`executeQueryInner`, LRU helper'ları, `metrics`, `executeCompareQuery`),
  (iii) **Comlink RPC yüzeyi** (api objesi).
- ⚠️ **SQL parça-birleştirme tableName için escId kullanmıyor**
  *(önemli)*: `\`"${tableName}"\`` ile çıplak template-literal interpolasyonu
  birçok yerde (satır 130, 219, 263, 387, 395, 414, 419, 433). `makeTableName`
  unicode harf + rakam + `_`'a kısıtlıyor, ama `escId` zaten mevcut
  (`@/engine/sql-utils`) — kullanılmalı; aksi hâlde bir ay sonra ad
  sterilizasyonu gevşetilirse silent SQL bug.
- 🔧 **Arrow → JS bigint dönüşümü tekrarı** *(önemli)*: `result.toArray().map(row
  => { json = row.toJSON(); for (k of keys) if (typeof json[k] === 'bigint')
  json[k] = Number(json[k]); })` paterni 5+ yerde (`executeQueryInner`,
  `buildPreview`, `exportFilteredRows` iki kez, `executeCompareQuery`). Bir
  `toJsRow(arrowRow)` helper'ı DRY eder, brief'in tekrar-yasağına da uyar.
- 🧹 **Dangling/duplicate JSDoc blokları** *(küçük)*: Satır 103-107 ile
  144-152 arasında iki adet `After creating an all_varchar table…`
  bloğu var; ilki `insertCsvAsTable`'a tutarsızca atfen yazılmış,
  ikincisi `createTypedView`'a ait. Satır 271-272 iki boş satır,
  satır 144 hayal-fonksiyon ("Convert an XLSX/XLS file to CSV via
  SheetJS") yorumu altında kod yok — eski silinen fonksiyondan kalmış
  artık.
- 🔧 **profileCache invalidation `loadFile`'da çağrılmıyor** *(küçük)*:
  `datasetCounter` her seferinde artırıldığı için aynı `tableName`
  iki kez üretilmez — pratik bug yok, ama API simetrisi açısından
  yeni dataset eklendiğinde `profileInvalidate(viewName)` çağrısı
  isabetli olur.
- 🔧 **TR'ye gömülü hata mesajı** *(küçük)*: Satır 789 `Çok fazla satır
  …` hata mesajı worker katmanında string olarak hard-coded; UI'de
  i18n ile gösteriliyor olabilir ama bu noktada locale bilgisi yok.
  Hata kodu/sentinel + UI tarafında çeviri daha tutarlı olur.
- 🔗 **Etkileşim**: Bütün `src/engine/*` modülleri buradan tüketiliyor.
  `worker-client.ts` (main thread) bu dosyadaki `QueryWorkerApi` type'ını
  re-export ediyor → tip değişikliği iki tarafı zincirler.

### src/engine/worker-client.ts

- 🔧 **`handleCrash(event)` event'i kullanmıyor** *(küçük)*:
  `ErrorEvent` mi `MessageEvent` mi ayırt edilmiyor; her ikisi de aynı
  davranışı tetiklediği için pratik etkisiz, ama `event.message` /
  `event.filename` console.error'a basılırsa operatöre faydası olur.
- 🔧 **`_resetWorkerClientForTests` underscore prefix** *(küçük)*:
  prod build'e sızıyor (test-only helper). Build tarafından tree-shake
  edilmesi için ya ayrı bir test-utils dosyasına çekilebilir ya da
  `import.meta.vitest` guard ile gizlenebilir.
- 🧹 Temiz, kalan bölümler. JSDoc düzeyi yüksek.

### src/engine/build-sql.ts

- 🔧 **`selectCols.push(expr === escId(col) ? expr : …)`** *(küçük)*:
  String referansyal-eşitlik bağımlı; çalışıyor ama groupExpr'i ufak
  bir tag (örn. tuple `[expr, needsAlias]`) ile dönmek niyet bakımından
  daha berrak olur.
- 🧹 `formatSqlForDisplay` regex-tabanlı; SQL string literal'inin içinde
  `LIMIT` / `WHERE` kelimesi olursa kırılır. Sadece cosmetic önizleme
  için kullanıldığı için kabul edilebilir, fakat veri-bağımlı bug riski
  belgelenmemiş — JSDoc'a "literal-içeren projection'ları bozabilir"
  notu eklenebilir.

### src/engine/build-compare-sql.ts

- 🔧 **`periodCase` ile `datePeriodShift` arasında yinelenen koşullar**
  *(küçük)*: ikisi de `${dateExpr} >= DATE '${a.start}' AND ${dateExpr}
  < DATE '${a.end}'` ifadesini tekrarlıyor; ortak bir
  `inPeriod(letter, bounds)` helper'ı işin iki yerini birden senkron tutar.
- 🔗 `buildSql`'in mantığıyla %70 paralel (`SELECT`/`FROM`/`WHERE`/`GROUP BY`/
  `ORDER BY` montajı). İki builder ortak bir `assembleStatement(parts)`
  helper'ı paylaşabilir; D-020'nin "iki mod aynı şekil dönsün" hedefi
  açısından da fayda var.
- 🔧 `daysBetween` UTC kullanıyor; iyi. Test ediliyor.

### src/engine/compare-bounds.ts
Temiz, test ediliyor.

### src/engine/column-overrides.ts

- 🧹 **`escId` duplicate** *(küçük, ama yaygın)*: `sql-utils.ts`'de
  birebir aynısı var. Yorum diyor "Duplicated from the worker — keep
  in sync"; gerçek senkron çağrısı yapılmıyor ve worker bunu zaten
  `sql-utils`'tan alıyor. Bu dosya da onu import etsin (lib içinde
  tree-shake ile birkaç byte fark eder, kod tek noktada toplanır).
- 🔧 `DATE_PARSERS` ile worker'daki `DATE_FORMATS` neredeyse aynı ama
  kontrat farklı (Record vs array). Ortak tek bir kaynağa çekilebilir;
  şu hâliyle iki yerde tutmak D-008'i kırılgan kılıyor.

### src/engine/crash-tracker.ts
Temiz, test ediliyor.

### src/engine/distinct-values.ts

- 🧹 **`escId` ve `escStr` duplicate** *(küçük)*: bkz. column-overrides
  notu. `sql-utils`'ten alınmalı.
- 🔧 `Math.max(1, Math.floor(args.limit))` — caller `limit ?? 200` ile
  set'liyor, NaN gelmesi ihtimal düşük; yine de `Number.isFinite`
  guard'ı bir SQL-injection-benzeri tek noktayı kapatır.

### src/engine/export-sql.ts
Temiz. Caller'lar `buildCondition` üzerinden filter inşaası yapıyor →
worker ile lock-step.

### src/engine/profiler.ts

- 🧹 **`escId` duplicate** *(küçük)*: sql-utils'ten alınabilir.
- 🔧 **N+1 sorgu paterni** *(önemli)*: `runProfileWithConnection`
  `Promise.all(columns.map(buildSampleValuesSql))` ile her sütun için
  ayrı bir DuckDB query atıyor. N=30 sütunlu bir dataset için 30 round-trip.
  Tek bir CTE içinde UNION ALL veya `LATERAL` ile birleştirilebilir; ya
  da sample tablo cache'lenip aynı bağlantıdan ardışık çekilir. Brief'in
  "profiling < 1 s" hedefi şu an karşılanıyor mu, ölçülmeli.
- 🔧 `inferSemanticHint` regex'i `EMAIL_RE`, `CURRENCY_RE`, `ISO_COUNTRY_RE`
  — performansları kabul edilebilir, ama `CURRENCY_RE` `/i` flag'i + uzun
  alternation; çok sütunlu örneklerde nadir bir hotpath olabilir.

### src/engine/spec-hash.ts

- 🔧 **FNV-1a 32-bit hash çakışma alanı** *(küçük)*: LRU 64 entry için
  problem değil; spec'lerin çok benzeyip tek hash'e düşme olasılığı
  düşük ama matematiksel olarak doğum-günü çakışması ≥1 olmak için
  ~85k spec gerekiyor. Mevcut işleyişte güvende, fakat hash bit
  genişliği bir comment'le belgelenebilir.
- 🧹 `stableStringify` recursive string concat — TS strict modda OK.

### src/engine/sql-utils.ts

- ⚠️ **`escVal(v: unknown)` tip-güvensiz** *(küçük)*: `between`/`in` için
  caller `f.value as Array<…>` cast'i yapıyor; `f.value` runtime'da yanlış
  şekilliyse silent SQL bug. Custom type guard'lar / `assertNever` ile
  pekiştirilebilir.
- 🔗 Kanonik DuckDB güvenliği noktası — diğer engine modülleri buradan
  beslenmeli; şu an üç dosya kendi kopyasını taşıyor (bkz. yukarıda).

### src/engine/value-transforms.ts

- 🧹 **`escId` + `escStr` duplicate** *(küçük)*: sql-utils'ten alınmalı.
- 🔧 **`trLower` (SQL) ↔ `trLowerJs` (JS) paralel implementasyon** *(önemli)*:
  iki tarafın birebir aynı normalleştirmeyi yapması zorunlu; aksi hâlde
  WHERE eşleşmeleri silent fail eder. `tests/unit/value-transforms.test.ts`
  var ama her Türkçe karakter çifti için round-trip test'i eksik olabilir
  — kapsam doğrulanmalı.
- 🔧 Çok büyük mapping (1000+ kayıt) `CASE WHEN … WHEN …` zinciri olarak
  inline ediliyor; DuckDB bu noktada planner pahasını arttırır. Yardımcı
  bir `lookup_table` JOIN'i alternatifi olabilir ama tipik kullanımda
  100'ün üstüne çıkma şansı düşük; not olarak duruyor.

### src/engine/widget-spec.ts

- 🔧 **Üçlü `isTimeAxis ? : hasBreakdown ? : ` zinciri** *(küçük)*: ilk iki
  branch aynı sort'u veriyor (`groupBy asc`). Tek koşul olarak birleşebilir:
  `(isTimeAxis || hasBreakdown) ? [{groupBy,'asc'}] : [{metric,'desc'}]`.
- 🔧 **`NUMERIC_SQL_TYPES.some(t => u.includes(t))`** *(küçük)*: substring
  kontrolü, `"INT64".includes("INT")` → true gibi yanlış pozitiflere açık
  (DuckDB üretmiyor ama tasarım kırılgan). `startsWith` veya bir Set + tam
  eşleşme daha güvenli.
- 🔗 Bu dosya widget UI'ı ile worker arasında **sözleşme** — değiştirilirken
  `Widget.tsx` + `WidgetSettingsModal.tsx` + tüm chart widget'ları
  beraber gözden geçirilmeli.

### src/engine/build-export-workbook.ts

- ⚠️ **300-satır kuralı ihlali** *(önemli)*: ~789 satır. Üç doğal
  parça: `writeTableSheet`, `writeChartDataSheet` (içinde
  `writeBreakdownBlock` + `writeCompareTableBlock` + `writeDeltaCells`),
  `writeChartImagesSheet`. Her biri kendi modülüne ayrılabilir; ortak
  helper'lar (`autoColumnWidth`, `applyTableBorders`, `coerceToDate`,
  `toCellValue`) `excel-helpers.ts`'ye taşınabilir.
- ⚠️ **Fonksiyon-uzunluk ihlali** *(önemli)*: `writeChartDataSheet`
  (~125 satır), `writeBreakdownBlock` (~80), `writeCompareTableBlock`
  (~95) — brief §7 "< 50 satır" sınırını aşıyor.
- 🔧 **`Number.isInteger(v) ? '#,##0' : '#,##0.##'` 5+ kez tekrarlanıyor**
  *(küçük)*: helper `pickInlineNumericFmt(v)` çıkarılmalı.
- 🔧 **`applyTableBorders` ↔ `applyTableBordersRange` yinelemesi** *(küçük)*:
  ilki ikincinin `startCol=1` özel hâli; birine indirilebilir.
- 🔧 **`coerceToDate` (bigint→ms varsayımı)** *(önemli)*: DuckDB-WASM bazen
  TIMESTAMP'i mikrosaniye (μs) bigint olarak döndürür; `Number(bigint)`
  doğrudan `new Date(...)`'a verilirse 1656896000000000 → 54765-yıl Date
  üretir (kod yorumu bug'ı kabul ediyor). Önce ölçeklendirme heuristiği:
  `> 1e14 ise / 1000` (μs→ms) eklenmeli; bu satır şu an Phase 12 öncesi
  çözülmüş gibi ama test koruyucusu eksik olabilir.
- 🔗 `features/compare/pivot` + `features/breakdown/pivot` `engine/`
  altından import ediliyor — katman ihlali: `engine/` `features/`'a
  bağımlı olmamalıydı. Pivot fonksiyonları `engine/` veya yeni bir
  `pivots/` ortak modülüne taşınmalı.

---

## Store + Persistence katmanı

### src/persistence/config-db.ts

- ⚠️ **11 versiyonlu migration zincirinin testi yok** *(önemli)*: v1→v11
  arasında özellikle v7'nin "rollback" + v8-v11'in backup/drop/restore
  pattern'ı kritik veri-koruma yolu. `tests/unit/` altında `config-db`
  testi yok. Brief §6: "All tests pass; TypeScript strict has zero
  errors" → tip-seviyesi yeşil ama davranış-seviyesi açık. Fresh
  install ve mid-version upgrade için en az smoke test gerekli.
- 🧹 **Migration içinde silent catch'ler** *(küçük)*: `await backup(...)`
  ve `restore(...)` etrafındaki `try { … } catch { /* Best effort */ }`
  bloklarında log yok. Production'da bir migration başarısızlığı sessizce
  geçer; kullanıcı kaybolan layout'unu fark eder ama nedenini öğrenemez.
  `console.warn('[configDb] v8 backup failed:', err)` çok yardımcı olur.
- 🔧 `layoutKey(datasetId, mode)` separator olarak `|` kullanıyor; eğer
  bir gün datasetId içinde `|` olursa çakışma. Bugün `makeTableName`
  buna izin vermiyor, gelecekteki esneklik açısından dikkat.

### src/store/dataset-store.ts

- ⚠️ **Tek store'a 3 farklı endişe** *(önemli)*: dataset registry +
  global filter listesi + drill-down history. Brief §4 "L2: State
  (Zustand) — query specs, UI state" diyor ama bu üçü farklı sorumluluk.
  `filtersStore` ayrı çekilirse `addFilter`'ın 40 satırlık merge
  mantığı izole olur, dataset CRUD'u sade kalır.
- ⚠️ **`addFilter` cross-filter mantığı** *(önemli)*: ~40 satır, brief §7
  "< 50 satır" sınırına dayanıyor, iç içe drill-down/manual ayırımı
  + 'in' merge'i. Pure helper'a (`mergeDrilldown(existing, new)`)
  çekilebilir ve test edilebilir.
- 🔧 **`applyOverrides` valueGroupings davranışı yorumla uyumsuz**
  *(önemli)*: JSDoc "Column re-typing invalidates groupings… Drop
  them" diyor; kod ise `updated: DatasetEntry = { id, fileName,
  columns, rowCount, preview, ...(hasOverrides ? { overrides } : {}) }`
  şeklinde inşa ediyor — `valueGroupings` field'ı listede yok, yani
  yan etki olarak düşüyor. Bu **implicit drop** kasıtlı (test eden var
  mı?) ama okuyucu için `delete updated.valueGroupings` veya açık
  yorum daha güvenli.
- 🧹 **Underscore-prefix unused destructure pattern'i** *(küçük)*:
  `setValueGroupings` ve `setDashboardName` içinde `{ field: _drop,
  ...rest }` + `void _drop`. `exactOptionalPropertyTypes` TS ayarı
  nedeniyle gerek olabilir; yine de `omit` helper'ı (`@/lib`'e küçük
  bir genel-amaçlı util) okunabilirliği arttırır.

### src/store/compare-config-store.ts

- 🔧 **`clear()` cache invalidation çok geniş** *(küçük)*: worker'da
  `invalidateCache(source)` hem `${source}:` hem `compare:${source}:`
  prefix'lerini siler — compare config silindiğinde normal-mode cache
  de düşer. Sadece compare keys'i silmek için worker'a yeni bir
  `invalidateCompareCache(source)` RPC eklenebilir.
- 🧹 **Silent Dexie catch'leri** *(küçük)*: `loadForDataset`/`save`/`clear`
  hepsinin catch'inde sadece yorum var, log yok.

### src/store/import-config-store.ts
Temiz, tek amaçlı.

### src/store/mode-store.ts
Temiz, silent catch'ler kabul edilebilir (default `'normal'` yeterli
fallback).

### src/store/pinned-filters-store.ts

- 🔧 **`isEmptyDraft` operator-bazlı dallanma** *(küçük)*: 15+ satır if
  zinciri; her yeni operator eklendiğinde burayı güncellemeyi unutmak
  kolay. Type-driven `Record<FilterOperator, (v) => boolean>` map'i
  bakımı kolaylaştırır.
- 🔧 `loadForDataset` `set({ drafts: initialDrafts })` ile başlıyor sonra
  `await` sonrası `set({ columns, loaded: true })` ile devam ediyor;
  bu arada eski drafts hâlâ ekrandaki state'i sürüyor. Race-guard
  doğru ama UX'te 1-frame'lik kararsız hâl olabilir. Ölçülmedi.

### src/store/storage-store.ts
Temiz.

### src/store/table-vis-store.ts
Temiz. Yorum açıkça session-state olduğunu söylüyor (kalıcı değil).

### src/store/ui-store.ts

- 🔧 **`activeNav` ↔ `widgetSettingsTarget` mutual-exclusion tip
  seviyesinde garanti edilmiyor** *(küçük)*: iki ayrı setter manuel
  olarak diğerini `null`'a çekiyor. Discriminated-union
  (`rightPanel: { kind: 'nav', id: NavId } | { kind: 'widget', id: string
  } | null`) ile state-makinesini TS doğrular ve bir gün biri yenisini
  açmayı unutsa derleyici yakalar.

### src/store/widget-runtime-store.ts
Temiz, render-engelleyici sıfır-değişim guard'ı sağlam.

### src/store/widgets-store.ts

- 🧹 **`buildDefaultWidgets` store içinde** *(küçük)*: bu seed fonksiyonu
  store mantığından bağımsız; `features/dashboard/default-layouts.ts`
  ya da `features/dashboard/default-widgets.ts` daha doğru yer. Store
  sadece persistence + state'i tutmalı.
- 🔧 **`migrateLegacyKinds` her `loadForDataset` çağrısında çalışıyor**
  *(küçük)*: tek sefer migration; "migrated" flag'i (preferences key)
  ile by-pass edilebilir. Bugünkü dataset sayısı küçük, etki ihmal
  edilebilir.
- 🔧 **`raw: string = w.kind` tip bypass** *(küçük)*: TS `WidgetKind`
  union'u eski 'grouped-bar' / 'multi-line' içermiyor; `as string`
  yapmadan generic `string` atama ile TS sıkı kontrolden kaçılıyor.
  Düzgün yol: `type LegacyKind = WidgetKind | 'grouped-bar' | 'multi-line'`.

---

## Features katmanı

### src/features/dashboard/

- **DashboardGrid.tsx (204)** — Temiz. Zone-bazlı bölünmüş RGL,
  `noteExtraRows` + `compareTableExtraRows` ile kısa açık helper'lar.
- **Widget.tsx (151)** — 🔧 5 koşullu dal (kpi / bar / line /
  compare-table / pie). `Record<WidgetKind, (props) => JSX>` dispatch
  tablosu ile DRY edilebilir, gelecekte yeni widget eklemek kolaylaşır.
- **use-persisted-layout.ts (116)** — Temiz; debounce + cancellation
  guard sağlam.
- **default-layouts.ts (199)** — Temiz, iyi belgelenmiş.

### src/features/filters/

- **FilterBar.tsx (56)** — 🧹 D-016 ile drill-down devre dışı; yorum
  `Breadcrumb / undo for drill-down — hidden while D-016 active` ile
  placeholder bırakılmış. D-016 "kod korunsun" diyor; mevcut hâl bu
  niyetle uyumlu.
- **FilterChip.tsx (68)** — Temiz.
- **column-types.ts (115)** — 🔧 `isNumericType` substring kontrolü
  `widget-spec.ts` ile aynı kalıp, aynı yanlış-pozitif riski. İki yer
  ortak tek bir `sql-type-class.ts` modülünü tüketmeli.
- **pinned/PinnedFilterBar.tsx (206)** — Temiz, iki useEffect'i ayrı
  endişeler (hydrate vs seed-missing).
- **pinned/TextSlot.tsx (272), NumericSlot.tsx (177), DateSlot.tsx (110)**
  — 🔧 Üç slot benzer iskeleti taşıyor (`useDraft` + emit + UI).
  Ortak `usePinnedSlot(column)` hook'una çekilebilir. *(küçük)*
- **pinned/ManagePinnedFiltersModal.tsx (191)** — 🧹 Dosya adı
  `…Modal.tsx` ama içerideki export `ManagePinnedFiltersForm` ve
  Phase 11'de sidebar sub-panel'e taşınmış. **Dosya adı yanıltıcı.**
  `ManagePinnedFiltersForm.tsx`'e yeniden adlandırılmalı.

### src/features/upload/

- **UploadButton.tsx (109) + UploadDropZone.tsx (191)** — ⚠️ **Ciddi
  duplikasyon** *(önemli)*: `handleFiles` mantığı (storage block
  kontrolü → setStatus → addDataset → dashboardName rehydration →
  profileDataset arka plan zinciri → refreshStorage) ikisinde de
  birebir aynı. Ortak `useUploadHandler()` hook'una çıkarılmalı;
  ~50 satırlık iş mantığı iki yerde sürdürülüyor.

### src/features/save-load/

- **column-match.ts (128)** — Temiz, iyi belgelenmiş; Levenshtein
  + sqlType bonus mantığı net.
- **export-config.ts (136)** — Temiz. 🧹 `stripDatasetId` underscore
  destructure pattern'i — bkz. dataset-store notu.
- **import-config.ts (343)** — ⚠️ **300 satırı ufak aştı** *(küçük)*.
  V1→V2 migration + plan + apply hep aynı dosyada; üçü ayrı modüllere
  ayrılabilir.
- **apply.ts (219)** — Temiz, transaction-temelli yazım sağlam.
- **SaveLoadButtons.tsx (179)** — 🔧 `handleImported` (~40 satır)
  override + groupings rehidrasyonunu içeriyor; ayrı helper'a
  çıkarılabilir.
- **ImportReviewModal.tsx (419)** — ⚠️ **300 satır kuralı ihlali**
  *(önemli)*: `ReviewRow` listesi + per-row dropdown'lar + portal
  modal kabuğu aynı dosyada. Row tablosu ayrı componente ayrılabilir.

### src/features/query-builder/

- **QueryBuilderModal.tsx (737)** — ⚠️ **Kuralı 2,4× aşıyor** *(önemli)*.
  Dosya adı "Modal" ama içerideki export `QueryBuilderForm` —
  Phase 11'de modal sidebar paneline taşındı, ad güncellenmedi.
  Multi-kind seçici + metric/groupBy/limit/breakdown kontrolleri +
  i18n kind labelleri hepsi tek yerde. Naturel bölünme: option-list
  consts, defaultTitle helper, formun gövdesi, validation.
- **WidgetSettingsModal.tsx (750)** — ⚠️ **En büyük TSX, 2,5×
  aşıyor** *(önemli)*. Aynı şekilde `Form` export ediyor. Title +
  limit + note + chartOptions + extraMetric labelleri + breakdown +
  dateBucket + SQL preview hepsi tek modülde. Doğal bölünme:
  metric labels editor, chart-options editor, breakdown editor,
  SQL preview toggle.

### src/features/column-settings/

- **ColumnSettingsModal.tsx (296)** — Sınırda (< 300). Temiz, draft
  + busy state'i sağlam.
- **ColumnSettingsButton.tsx (64), ColumnMatchCheckButton.tsx (87)**
  — Temiz.

### src/features/value-groupings/

- **MapEditor.tsx (461)** — ⚠️ **300-satır kuralı ihlali** *(önemli)*:
  distinct-değerler yüklemesi + selection state + search + label
  atama UI'ı hepsi tek componentte. **`fallback`/`otherLabel`** alanları
  kullanılmıyor (yorum: "Phase 10 step 6'da kaldırıldı, persisted
  shape'de tutuluyor"). Bu özelliği taşıyan UI satırları **dead UX**
  ama persisted şema kalıyor; kabul edilebilir geçici durum.
- **BinEditor.tsx (198)** — Temiz; trailing-empty-row pattern'i akıcı.
- **ValueGroupingsModal.tsx (293)** — Sınırda (< 300). Temiz.
- **ValueGroupingsButton.tsx (65)** — Temiz.

### src/features/compare/

- **CompareConfigPanel.tsx (408)** — ⚠️ **300 satır kuralı ihlali**
  *(önemli)*: dateColumn auto-pick + year range fetch + periodA/B
  dropdown'ları + monthly/quarterly/semiannual/yearly konuşmaları
  tek componentte. `useDateColumnYears(datasetId, dateColumn)`
  hook'una çekilince hem 300 satır altına iner hem de cache'lenir.
- **CompareEmptyHint.tsx (44)** — Temiz.
- **format-period.ts (34)** — Temiz.
- **pivot.ts (232)** — Temiz.
  🧹 **`categoryKey` ve `isoFromEpoch` duplikasyonu** *(önemli)*: birebir
  aynı fonksiyonlar `features/breakdown/category-key.ts` içinde
  export ediliyor. Bu dosya da onu import etmeli; bugün dosyanın iç
  fonksiyonlarını sürdürmek demek = iki yerde aynı edge-case
  düzeltmesi (örn. epoch threshold) yapmak demek.

### src/features/breakdown/

- **category-key.ts (43)** — Temiz, **paylaşılması gereken** kanonik
  kopya. Yorum açıkça "Mirrors the compare-mode `categoryKey` helper"
  diyor — yorum-driven senkronizasyon bugün canlı, yarın bozulur.
- **pivot.ts (134)** — Temiz, iyi belgelenmiş.

### src/features/export/

- **chart-registry.ts (60) + compare-table-registry.ts (71)** — 🔧
  İki registry %95 birebir aynı pattern (Map + register/unregister +
  list + reset-for-tests + `useXRegistration` hook). Generic
  `createRegistry<TEntry>()` helper'ı ile DRY edilebilir *(küçük)*.
- **ChartExportButton.tsx (86)** — Temiz.
- **ExcelExportButton.tsx (344)** — ⚠️ **300 satır kuralı ihlali**
  *(önemli)*. UI variant (sidebar / compact) + warn/hard limit kontrolü
  + buildSpec çağrıları + workbook hazırlama; UI ve iş mantığı
  ayrılabilir.
- **DashboardPdfButton.tsx (639)** — ⚠️ **300 satır kuralı ihlali**
  *(önemli)*: PDF kapak sayfası + chart-per-page + compare-table render
  + jspdf'in lazy import'u + Roboto font yükleme + tema renkleri
  hepsi tek dosyada. Doğal modüller: `pdf-layout.ts` (sayfa
  boyutları/marjlar), `pdf-fonts.ts` (Roboto yükleme), `pdf-charts.ts`
  (chart snapshot), `pdf-compare-tables.ts` (compare table render).

---

## Widgets katmanı

### src/widgets/BarChart.tsx (301) + LineChart.tsx (259)

- ⚠️ **Kritik duplikasyon** *(kritik)*: iki dosya ~%85 birebir aynı
  kod taşıyor:
  - Aynı `compareInfo` useMemo bloğu (`pivotCompareRows` çağrısı,
    `hasA/hasB` çıkarımı)
  - Aynı option-building useMemo (rawCategories, formattedCategories,
    legend rows, grid bottom hesabı, breakdown gating, compare gating)
  - Aynı `useChartRegistration` + `WidgetContainer` + `CompareEmptyHint`
    sarmalı
  - Tek fark: `series` ürünündeki `type: 'bar'` ↔ `'line'`, `label`
    (bar) ↔ `smooth` (line).
  - Etki: aynı hata iki dosyada giderilmeli, her grid bottom değişikliği
    iki yerde yapılmalı. Şu an `chart-axis-config` üzerinden bazı şeyler
    paylaşılıyor ama duplike olan iş mantığının kendisi.
  - Çözüm: `useCategoryChartOption(spec, options, theme, kind)` hook'u
    + minimal `BarChartWidget`/`LineChartWidget` shell. ~400 satırlık
    azalma + tek nokta tutarlılık.
- ⚠️ **Her iki dosya da 300 sınırına yakın** *(önemli)*: BarChart
  ihlal ediyor (301), LineChart sınırda (259). Ortak hook'a çekilince
  ikisi de küçülür.

### src/widgets/PieChart.tsx (307)

- ⚠️ **300 satır kuralı ihlali** *(önemli)*: 307 satır. Bar/Line'la
  pivot/breakdown yapısı paylaşmadığı için tam ortak hook'a girmesi
  güç ama `readBadgeColors`, `buildPieLabelFormatter` ortak `chart-helpers`
  modülüne taşınabilir.
- 🔧 `readBadgeColors` her render'da `getComputedStyle` okuyor; theme
  swap'lerinde bu OK ama bir useMemo + theme'e bağlı dep liste daha
  iyi olur.

### src/widgets/DataTable.tsx (455)

- ⚠️ **300 satır kuralı ihlali** *(önemli)*: TanStack table + column
  visibility + sorting + pagination + tarih formatlama + ExcelExport
  butonu + scroll davranışı hepsi tek componentte. `useDataTableColumns`
  hook'u ve tarih formatları için ayrı helper modül ile bölünebilir.
- 🔧 **`formatDateLike` ile `widgets/chart-axis-config.ts:formatAxisLabel`
  ve `features/compare/pivot.ts:isoFromEpoch` üçüncü kopya** *(önemli)*:
  tarih biçimleme mantığı en az üç yerde tekrarlanıyor. Ortak
  `date-format.ts` modülü gerekli.
- 🧹 **`EMPTY_VISIBILITY` + `EMPTY_ROWS` sabit referansları**: React 18
  useSyncExternalStore bug'ı için workaround. Yorum sağlam, anlamlı.

### src/widgets/CompareTableWidget.tsx (251)

- 🔧 `snapshotRef` + `useCompareTableRegistration` patern'i sağlam;
  iyi belgelenmiş.
- Temiz.

### src/widgets/KpiCard.tsx (208)

- 🔧 `CompareKpiBody` parametre destructure'da kullanılmayan parametreler
  (`labelB: _labelB`, `valueB: _valueB`). Niyet açık (sign + delta
  zaten precomputed) ama yine de "neden var ki?" sorusu doğuruyor;
  yorum açıklayabilirdi.
- Temiz.

### src/widgets/WidgetContainer.tsx (237)

- 🔧 ErrorBoundary class component'i — React zorunluluğu. `epoch` ile
  retry akıllı. Temiz.
- 🔧 SVG'ler inline (drag handle / settings gear / × kapatma) — kabul
  edilebilir, hiçbir CDN/icon paketi yok (privacy gereği).

### src/widgets/chart-axis-config.ts (294)

- Kanonik chart helper modülü. Temiz.
- 🔧 `formatAxisLabel` + `formatBucketedDate` zaten ortak; ama
  `DataTable.formatDateLike` ve `compare/pivot.isoFromEpoch` ile
  paylaşılmıyor. Tarih biçimleme tek noktada toplanmalı.

### src/widgets/ReloadButton.tsx (52)
Temiz.

---

## Components katmanı

### src/components/BasicTable.tsx (72)

- 🧹 **Ölü dosya / kullanılmayan** *(önemli)*: `grep -r "BasicTable"
  src/` yalnızca dosyanın kendisini buluyor. Hiçbir yerden import
  edilmiyor. Phase 1'in geçici preview tablosuydu; Phase 3'te
  `DataTable` ile değişti. Silinebilir.

### src/components/DevPanel.tsx (124)
Temiz, dev-only overlay.

### src/components/Sidebar.tsx (258)
Temiz; `subPanels` slot prop'u şık.

### src/components/PrivacyModal.tsx (136)
Temiz.

### src/components/PrivacyIndicator.tsx (43)

- 🧹 **Ölü dosya / kullanılmayan** *(önemli)*: `grep -r
  "import.*PrivacyIndicator" src/` boş döndü. Sidebar.tsx kendi
  inline kilit butonunu render ettiğinden ayrı `PrivacyIndicator`
  componenti unutulmuş. Silinebilir.

### src/components/StorageQuotaPanel.tsx (92)
Temiz.

### src/components/ThemeSwitcher.tsx (69)
Temiz.

### src/components/ModeToggle.tsx (96)
Temiz, segmented control patern'i tutarlı.

### src/components/LanguageSwitcher.tsx (38)

- 🔧 `i18n.language.startsWith('en') ? 'en' : 'tr'` — varsayılan TR'ye
  düşürüyor. Yeni bir lokal eklenirse mantık bozulur. `SUPPORTED_LOCALES`
  içinde bul-yoksa-default yapan helper daha sağlam.

---

## App shell + hooks + lib + themes + i18n + types

### src/app/App.tsx (566)

- ⚠️ **300-satır kuralı ihlali** *(önemli)*: 566 satır. Top bar +
  6 sidebar sub-panel kompozisyonu + compare banner + dashboard grid
  + `DashboardNameInput` (inline form) hepsi tek dosyada. Doğal
  bölünme: `CompareBanner.tsx`, `DashboardNameInput.tsx`,
  `useDashboardLifecycle()` hook'u (iki ana effect'i içine alır).
- 🔧 **Yorum-driven dep array kırılganlığı** *(önemli)*: İki `useEffect`'in
  dep listesi yorumlarda "depend on the *id* and the columns array
  specifically — depending on the whole entry would re-fire..."
  şeklinde uyarılarla geliyor. Bu pattern Zustand
  `subscribeWithSelector` veya `useShallow` ile çok daha sağlam olur;
  bugünkü hâl bir gözden kaçan dep yenilemesi ile sonsuz döngüye
  düşer.
- 🔧 `tableSpec` `useMemo`'sunun içindeki `transforms` inşaası küçük
  ama `App.tsx`'in iş mantığını arttırıyor. `buildTableSpec(entry, filters)`
  helper'a alınabilir.

### src/app/main.tsx (112)

- 🧹 **`ensureConfigDbOpens` veri kaybı riski** *(önemli)*: Dexie
  schema açılırsa hata verirse `rawDeleteIndexedDb` ile tüm config'i
  siliyor. Yorum bunu "safe last resort" diye açıklıyor ama kullanıcıya
  bildirim yok (sadece console.warn). Bir migration bug'ı tüm
  dashboard'ları sessiz şekilde uçurur. Önerilen: silmeden önce
  `confirm()` dialog'u ya da en azından üst kademede görünür hata
  mesajı. Brief §14 "silence is the failure mode" yorumunu da
  ihlal ediyor.

### src/app/index.css

- Tema değişkenleri orada (themes/tokens.css ayrı). İncelenmedi —
  Tailwind globalleri + spinner. Açılış reset'i.

### src/hooks/useEChartsInstance.ts (125)

- Temiz, dispose discipline brief §3.3 + Phase 3 zorunluluğunu
  karşılıyor. `LegacyGridContainLabel` register'ı için sağlam yorum.
- 🔧 Init useEffect'i `[]` dep array — yorum strict-mode-safe diyor.
  `chartRef.current!` non-null assertion (`useRef<HTMLDivElement>(null!)`)
  yardımcı tip kullanımı; başlangıç tip-güvenli.

### src/hooks/useFocusTrap.ts (60)
Temiz.

### src/hooks/useQueryResult.ts (179)

- 🔧 **İki `eslint-disable react-hooks/exhaustive-deps`** *(önemli)*:
  brief §7 "no eslint-disable without an inline comment explaining why
  and a plan to remove" diyor; yorum var ama "plan to remove" yok.
  Kabul edilebilir ancak ortadan kaldırma planı belgelenmeli.
- 🔧 Hash bağımlı dispatchKey + bail check + race-guard çok katmanlı;
  testle korunmadığı sürece refactor riski yüksek.
- 🔧 Compare-mode "no config" durumunda `data=null` + `isLoading: false`
  — widget'lar boş hücre gösterir. UX: kullanıcıya "config seç" yönlendirmesi
  `App.tsx`'teki `CompareConfigPanel` tarafından sağlanıyor; OK ama
  bir widget bağımsız mount edilirse aynısı görünmez. Belgelenmiş.

### src/lib/assert.ts (23)

- 🧹 **Ölü dosya / kullanılmayan** *(önemli)*: `grep -r "assert\(|assertDefined\("
  src/` yalnızca `lib/assert.ts`'nin kendisini buluyor. Hiçbir yerden
  import edilmiyor. Silinebilir, ya da invariant kontrolleri için
  doğru yerlere serpiştirilmeli (örn. `widget-spec.ts` içindeki
  `groupBy!` non-null assertion'ları aslında `assertDefined` ile
  korunmalı).

### src/lib/clear-all.ts (38)
Temiz.

### src/lib/focus-trap.ts (71)
Temiz, iyi belgelenmiş.

### src/lib/html2canvas-stub.ts (21)

- 🧹 İlk bakışta dead görünüyor (grep boş) ama Vite alias üzerinden
  jsPDF tarafından import ediliyor (`vite.config.ts` `resolve.alias`
  bölümünde tanımlanıyor — kontrol edilmeli). Yorumda gerekçe sağlam:
  brief §14 html2canvas yasak. Bu **niyetli stub**; bulgu değil.

### src/lib/sanitize-filename.ts (28)
Temiz.

### src/lib/storage-estimate.ts (90)
Temiz.

### src/themes/theme-config.ts (47)
Temiz. `THEME_LIST.label` field'ı statik İngilizce ('Light' / 'Dark' /
…) — TR/EN switch ediyor mu? Yorum diyor ki "ThemeSwitcher t(...) ile
çeviriyor"; `THEME_LIST[i].label` aslında kullanılmıyor → tedbirsiz
ama zararsız field. 🧹 küçük.

### src/themes/tokens.css
CSS custom properties — incelenmedi (saf stylesheet).

### src/i18n/index.ts (45)

- 🧹 **`STORAGE_KEY` / `LOCALE_STORAGE_KEY` ölü export** *(küçük)*:
  Sadece bu dosyada referans var, dışarıdan import yok. Yorumun
  kendisi diyor "biz localStorage kullanmıyoruz" — bu sabit ihtiyaç
  duyulmuyor. Silinebilir.

### src/i18n/locales/{tr,en}/common.json
Çeviri katalogları — i18n-coverage testi keyleri eşliyor (geçti).
Bulgu yok.

### src/types/*.ts

- **query.ts (294)** — sınırda. Güçlü JSDoc, tip-discriminated unions
  doğru kullanılmış.
- **widget.ts (120)** — Temiz.
- **dataset.ts (60)** — Temiz.
- **dashboard-config.ts (119)** — Temiz, v1/v2 migration yapısı net.
- **vite-env.d.ts** — Vite environment types.

---

## Tests + Public + CI + Kök config

### tests/unit/ (26 dosya, 3060 satır)

- ⚠️ **Test boşlukları** *(önemli)*:
  - **Yok**: `config-db.test.ts` — 11 versiyonlu Dexie migration zinciri
    test edilmemiş (en kritik veri-koruma yolu).
  - **Yok**: `dataset-store.test.ts` — `addFilter`'ın drill-down/manual
    merge mantığı 40 satırlık karmaşıklık, test yok.
  - **Yok**: `useQueryResult.test.ts` — compare/normal mode dispatch
    + cache short-circuit + worker generation invalidation kompleks
    hook, test yok.
  - **Yok**: `query.worker.test.ts` — DuckDB worker entegrasyon testi.
    Pure SQL builder testleri var ama uçtan uca alım/typed view rebuild
    test edilmiyor.
- 🧹 **`smoke.test.ts`** *(küçük)*: `assert/assertDefined`'i test
  ediyor — production'da hiç kullanılmıyor; bu test sadece var
  olduğunu doğruluyor. Modül silinirse test de silinmeli.
- Diğer testler: spec-hash, build-sql, build-compare-sql, compare-pivot,
  export-import-config, value-transforms, profiler, i18n vb. iyi yazılmış
  ve helper'ları kapsamlı şekilde sınıyor.

### public/coi-serviceworker.js

- 🔧 Dosya başında `/* eslint-disable */` var. Üçüncü-parti shim
  (gzuidhof/coi-serviceworker MIT) olduğundan kabul edilebilir;
  başlık yorumu kaynağı belirtiyor. Güvenli.

### public/CNAME
Statik metin, kapsam dışı.

### .github/workflows/deploy.yml
Temiz. typecheck + test + build sırası doğru, concurrency: pages tek
runner garantili.

### Kök config dosyaları

- **package.json (54)**:
  - 🧹 **`papaparse` kullanılmıyor** *(önemli)*: `dependencies` içinde
    `papaparse@5.4.1` + `@types/papaparse@5.3.15` var, ama
    `grep -r "papaparse" src/` boş döndü. Brief §3 "PapaParse (csv) —
    Both must run in worker" diyor; gerçekte CSV path'i DuckDB'nin
    `read_csv_auto`'su üzerinden gidiyor (`query.worker.ts:131`).
    PapaParse hiç kullanılmıyor — silinebilir veya gerçek bir kullanım
    yolu ile reaktive edilmeli. Brief ile gerçek durum uyumsuz.
  - 🔧 **Dep versiyon karışıklığı** *(küçük)*: bazıları sabit
    (`react: 18.3.1`), bazıları caret (`^14.1.3`, `^4.4.2`). Brief
    §11.2 "Pin exact versions" diyor; reproducible build için tutarlı
    pinleme önerilir.
- **tsconfig.app.json (33)**: brief §7'nin tüm strict ayarlarını
  karşılıyor (`noUnusedLocals`, `noUncheckedIndexedAccess`,
  `exactOptionalPropertyTypes`, `noImplicitReturns`, …). Çok iyi.
- **tsconfig.json**: project references — temiz.
- **vite.config.ts (68)**: Temiz; vendor manual-chunks splitting iyi
  düşünülmüş; html2canvas alias için sağlam yorum.
- **vitest.config.ts (15)**: Temiz.
- **eslint.config.js (95)**: Temiz, browser ↔ Node global ayrımı doğru.
- **postcss.config.js, tailwind.config.js, index.html**: standart şablonlar,
  bulgu yok.
- **.gitignore, .nvmrc, tsconfig.node.json**: bulgu yok.

