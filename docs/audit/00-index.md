# Audit Index — Kapsamlı Kod Denetimi

> Kaynak branch: `docs/audit-and-guides` (`phase/12-github-pages` tip'inden
> dallandı, böylece henüz merge edilmemiş Phase 12 değişiklikleri de kapsama
> dahil). Tüm tracked kaynak + test + config + doc dosyaları taranır.
> Her dosya için bulgular `01-findings.md`'ye yazılır.

**Lejant:**
- `[ ]` denetlenmedi
- `[x]` denetlendi, bulgu işlendi
- `[-]` denetlenmedi (uygulama dışı: binary, lock, generated)

## Sayım

| Kategori | Adet |
|---|---|
| Kaynak (`src/**/*.{ts,tsx}`) | 102 |
| Test (`tests/unit/*.test.ts`) | 26 |
| Stil + asset (`src/**/*.{css,json,ttf}`) | 6 |
| Public + workflow | 3 |
| Konfig (kök) | 12 |
| Doküman (mevcut `docs/**`) | 19 |

Toplam tracked: ~189 dosya. Audit kapsamına alınacak (kod + config + i18n):
~130 dosya. Mevcut docs ve binary asset'ler kapsamda değil.

---

## src/app

- [x] src/app/App.tsx
- [x] src/app/main.tsx
- [x] src/app/index.css

## src/workers

- [x] src/workers/query.worker.ts

## src/engine

- [x] src/engine/build-compare-sql.ts
- [x] src/engine/build-export-workbook.ts
- [x] src/engine/build-sql.ts
- [x] src/engine/column-overrides.ts
- [x] src/engine/compare-bounds.ts
- [x] src/engine/crash-tracker.ts
- [x] src/engine/distinct-values.ts
- [x] src/engine/export-sql.ts
- [x] src/engine/profiler.ts
- [x] src/engine/spec-hash.ts
- [x] src/engine/sql-utils.ts
- [x] src/engine/value-transforms.ts
- [x] src/engine/widget-spec.ts
- [x] src/engine/worker-client.ts

## src/store

- [x] src/store/compare-config-store.ts
- [x] src/store/dataset-store.ts
- [x] src/store/import-config-store.ts
- [x] src/store/mode-store.ts
- [x] src/store/pinned-filters-store.ts
- [x] src/store/storage-store.ts
- [x] src/store/table-vis-store.ts
- [x] src/store/ui-store.ts
- [x] src/store/widget-runtime-store.ts
- [x] src/store/widgets-store.ts

## src/persistence

- [x] src/persistence/config-db.ts

## src/features/breakdown

- [x] src/features/breakdown/category-key.ts
- [x] src/features/breakdown/pivot.ts

## src/features/column-settings

- [x] src/features/column-settings/ColumnMatchCheckButton.tsx
- [x] src/features/column-settings/ColumnSettingsButton.tsx
- [x] src/features/column-settings/ColumnSettingsModal.tsx

## src/features/compare

- [x] src/features/compare/CompareConfigPanel.tsx
- [x] src/features/compare/CompareEmptyHint.tsx
- [x] src/features/compare/format-period.ts
- [x] src/features/compare/pivot.ts

## src/features/dashboard

- [x] src/features/dashboard/DashboardGrid.tsx
- [x] src/features/dashboard/Widget.tsx
- [x] src/features/dashboard/default-layouts.ts
- [x] src/features/dashboard/use-persisted-layout.ts

## src/features/export

- [x] src/features/export/ChartExportButton.tsx
- [x] src/features/export/DashboardPdfButton.tsx
- [x] src/features/export/ExcelExportButton.tsx
- [x] src/features/export/chart-registry.ts
- [x] src/features/export/compare-table-registry.ts

## src/features/filters

- [x] src/features/filters/FilterBar.tsx
- [x] src/features/filters/FilterChip.tsx
- [x] src/features/filters/column-types.ts
- [x] src/features/filters/pinned/DateSlot.tsx
- [x] src/features/filters/pinned/ManagePinnedFiltersModal.tsx
- [x] src/features/filters/pinned/NumericSlot.tsx
- [x] src/features/filters/pinned/PinnedFilterBar.tsx
- [x] src/features/filters/pinned/TextSlot.tsx

## src/features/query-builder

- [x] src/features/query-builder/QueryBuilderModal.tsx
- [x] src/features/query-builder/WidgetSettingsModal.tsx

## src/features/save-load

- [x] src/features/save-load/ImportReviewModal.tsx
- [x] src/features/save-load/SaveLoadButtons.tsx
- [x] src/features/save-load/apply.ts
- [x] src/features/save-load/column-match.ts
- [x] src/features/save-load/export-config.ts
- [x] src/features/save-load/import-config.ts

## src/features/upload

- [x] src/features/upload/UploadButton.tsx
- [x] src/features/upload/UploadDropZone.tsx

## src/features/value-groupings

- [x] src/features/value-groupings/BinEditor.tsx
- [x] src/features/value-groupings/MapEditor.tsx
- [x] src/features/value-groupings/ValueGroupingsButton.tsx
- [x] src/features/value-groupings/ValueGroupingsModal.tsx

## src/widgets

- [x] src/widgets/BarChart.tsx
- [x] src/widgets/CompareTableWidget.tsx
- [x] src/widgets/DataTable.tsx
- [x] src/widgets/KpiCard.tsx
- [x] src/widgets/LineChart.tsx
- [x] src/widgets/PieChart.tsx
- [x] src/widgets/ReloadButton.tsx
- [x] src/widgets/WidgetContainer.tsx
- [x] src/widgets/chart-axis-config.ts

## src/components

- [x] src/components/BasicTable.tsx
- [x] src/components/DevPanel.tsx
- [x] src/components/LanguageSwitcher.tsx
- [x] src/components/ModeToggle.tsx
- [x] src/components/PrivacyIndicator.tsx
- [x] src/components/PrivacyModal.tsx
- [x] src/components/Sidebar.tsx
- [x] src/components/StorageQuotaPanel.tsx
- [x] src/components/ThemeSwitcher.tsx

## src/hooks

- [x] src/hooks/useEChartsInstance.ts
- [x] src/hooks/useFocusTrap.ts
- [x] src/hooks/useQueryResult.ts

## src/lib

- [x] src/lib/assert.ts
- [x] src/lib/clear-all.ts
- [x] src/lib/focus-trap.ts
- [x] src/lib/html2canvas-stub.ts
- [x] src/lib/sanitize-filename.ts
- [x] src/lib/storage-estimate.ts

## src/themes + i18n + types + assets

- [x] src/themes/theme-config.ts
- [x] src/themes/tokens.css
- [x] src/i18n/index.ts
- [x] src/i18n/locales/en/common.json
- [x] src/i18n/locales/tr/common.json
- [x] src/types/dashboard-config.ts
- [x] src/types/dataset.ts
- [x] src/types/query.ts
- [x] src/types/widget.ts
- [x] src/vite-env.d.ts
- [-] src/assets/fonts/Roboto-Regular.ttf (binary)
- [-] src/assets/fonts/Roboto_Condensed-Bold.ttf (binary)
- [-] src/assets/fonts/README.md (docs, kapsam dışı)

## tests/unit

- [x] tests/unit/breakdown-pivot.test.ts
- [x] tests/unit/build-compare-sql.test.ts
- [x] tests/unit/build-export-workbook.test.ts
- [x] tests/unit/build-sql.test.ts
- [x] tests/unit/chart-axis-date-format.test.ts
- [x] tests/unit/chart-registry.test.ts
- [x] tests/unit/column-match.test.ts
- [x] tests/unit/column-overrides.test.ts
- [x] tests/unit/compare-bounds.test.ts
- [x] tests/unit/compare-pivot.test.ts
- [x] tests/unit/crash-tracker.test.ts
- [x] tests/unit/distinct-values.test.ts
- [x] tests/unit/export-import-config.test.ts
- [x] tests/unit/export-sql.test.ts
- [x] tests/unit/focus-trap.test.ts
- [x] tests/unit/format-period.test.ts
- [x] tests/unit/i18n.test.ts
- [x] tests/unit/mode-store.test.ts
- [x] tests/unit/pinned-filters-store.test.ts
- [x] tests/unit/profiler.test.ts
- [x] tests/unit/sanitize-filename.test.ts
- [x] tests/unit/smoke.test.ts
- [x] tests/unit/spec-hash.test.ts
- [x] tests/unit/storage-estimate.test.ts
- [x] tests/unit/value-transforms.test.ts
- [x] tests/unit/widget-spec.test.ts

## public + CI

- [x] public/coi-serviceworker.js
- [-] public/CNAME (statik metin)
- [x] .github/workflows/deploy.yml

## Kök config

- [x] package.json
- [x] tsconfig.json
- [x] tsconfig.app.json
- [x] tsconfig.node.json
- [x] vite.config.ts
- [x] vitest.config.ts
- [x] eslint.config.js
- [x] postcss.config.js
- [x] tailwind.config.js
- [x] index.html
- [x] .gitignore
- [x] .nvmrc

---

## İlerleme

- Toplam denetlenecek: **130 dosya**
- Tamamlanan: **130**
- Kalan: **0**
- Durum: ✅ **Tüm dosyalar denetlendi.**

Bulgular `01-findings.md`'de. Kategorize özet `02-summary.md`'de,
gerekçeli revize hedefleri `03-revision-targets.md`'de.
