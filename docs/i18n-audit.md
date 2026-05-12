# i18n Audit — Phase 10 Step 9

Tracks the file-by-file i18n sweep for Phase 10's "Dil değiştirme her
yere etki etmiyor" complaint. Goal: every user-visible string flows
through `useTranslation().t(...)` or an equivalent indirection. Also
TR strings get a wording review while we're touching each file.

## Methodology

1. Walk the codebase in batches (one batch = one commit).
2. For each file:
   - List any **hard-coded user-visible** strings (JSX text, ARIA
     labels, titles, placeholders, alerts, error messages surfaced
     to the user).
   - Add i18n keys + tr/en values for them.
   - Note typos / clarity issues in the TR side as we go.
3. Update this file with status: `audit / fix / verify` per row.

JSDoc comments and worker SQL strings are **out of scope** — they're
not surfaced to the user.

## Legend

- `audit` — file scanned, findings listed.
- `fix` — keys added + strings routed through `t(...)`.
- `verify` — manual screenshot check after a build pass.

---

## File map

| Area | File | Status | Notes |
|---|---|---|---|
| App shell | `src/app/App.tsx` | fix (batch 1 → 8) | "exceltocharts" header is the app name (Step 12 will rename); empty-state copy moved to drop zone (Step 11). Batch 8 closed the last leak: the inline dashboard-name input's `aria-label` + `title` were the hardcoded TR string "Pano adı". Now keyed under `dashboardName.label` (Pano adı / Dashboard name). |
| App shell | `src/components/Sidebar.tsx` | audit (batch 1) | "Paneli aç / Paneli kapat" already keyed (`sidebar.open` / `sidebar.close`). |
| App shell | `src/components/ModeToggle.tsx` | audit | All TR via `t('mode.label')` / `t('mode.normal')` / `t('mode.compare')`. |
| App shell | `src/components/PrivacyIndicator.tsx` | fix (batch 6) | Was English-only ("Offline Mode" + aria) on a TR build. Indicator label and aria moved to `privacy.indicatorLabel` / `privacy.indicatorAria`. |
| App shell | `src/components/PrivacyModal.tsx` | fix (batch 6) | Title, close aria, footer button, and four heading+body paragraphs — all hard-coded English. Extracted a tiny `PrivacySection` so the 4 paragraphs read as data (heading + body keys) instead of duplicated JSX; kept the inline `<strong>` on the headings. New `privacy.*` namespace. |
| App shell | `src/components/LanguageSwitcher.tsx` | audit (no change) | Already fully wired via `t('language.*')`. No action. |
| App shell | `src/components/ThemeSwitcher.tsx` | fix (batch 6) | THEME_LIST's static `.label` field was rendering English ("Light / Dark / Minimal / Colorful") in the dropdown button + the listbox options + the trigger's aria. Resolved via `t('theme.options.${opt.id}')` at render time, with `t('theme.ariaPattern', { label })` for the aria. `.label` kept on the type as a non-translated fallback (same pattern as the operator-labels arrays in `column-types.ts`). |
| Sidebar buttons | `src/features/filters/pinned/ManagePinnedFiltersButton.tsx` | fix (batch 1) | "Sütunları Yönet" → `sidebar.button.managePinnedFilters`. |
| Sidebar buttons | `src/features/column-settings/ColumnSettingsButton.tsx` | fix (batch 1) | "Sütun ayarları" → `sidebar.button.columnSettings`. |
| Sidebar buttons | `src/features/column-settings/ColumnMatchCheckButton.tsx` | fix (batch 1) | "Eşleşmeleri kontrol et" + tooltip → keyed. |
| Sidebar buttons | `src/features/value-groupings/ValueGroupingsButton.tsx` | fix (batch 1) | "Değer gruplama" → `sidebar.button.valueGroupings`. |
| Sidebar buttons | `src/features/save-load/SaveLoadButtons.tsx` | fix (batch 1) | "Panoyu dışa aktar (.json)" / "Panoyu içe aktar (.json)" → keyed. |
| Export | `src/features/export/ExcelExportButton.tsx` | fix (batch 5) | Sidebar + compact variants, busy state, `errors.noRowsToExport`, too-many-rows guard, large-confirm dialog, generic failure — all under `export.excel.*` with `{{rows}}` / `{{limit}}` / `{{message}}` interpolation. |
| Export | `src/features/export/DashboardPdfButton.tsx` | fix (batch 5) | Button label + busy + the cover page (title, source, summary, generated, filters header, no-filters) routed via `export.pdf.*`. `t` and a derived `dateLocale` (tr-TR / en-US) threaded into `drawCoverPage` so the cover text and timestamp match the active locale. |
| Export | `src/features/export/ChartExportButton.tsx` | fix (batch 5) | "PNG olarak indir" tooltip + the `${title} grafiğini PNG olarak indir` aria + the not-ready alert → `export.png.*` (`{{title}}` interpolation). |
| Filters | `src/features/filters/FilterBar.tsx` | fix (batch 3) | "Tümünü temizle" → `filters.clearAll`. |
| Filters | `src/features/filters/FilterChip.tsx` | fix (batch 3) | Chip body + remove aria. Operator labels (`is empty`, `between`, `contains`, …) routed through `filters.op.*` so a TR build no longer leaks English. `notIn`, `between`, `contains`, `notContains` get `{{value}}` / `{{lo}}` / `{{hi}}` interpolation; multi-select chip uses `filters.chip.countIn`. |
| Filters | `src/features/filters/column-types.ts` | fix (batch 3) | Added `opLabelKey(op)` helper that maps a `FilterOperator` to its `filters.op.*` i18n key. Static `.label` arrays kept untouched as a non-translated fallback; UI callers prefer `t(opLabelKey(op))`. |
| Filters | `src/features/filters/pinned/PinnedFilterBar.tsx` | fix (batch 3) | Empty-state hint, apply title (with `{{n}}` dirty count), reset title. |
| Filters | `src/features/filters/pinned/DateSlot.tsx` | fix (batch 3) | From/To labels + per-input `aria-label` with `{{column}}` interpolation. |
| Filters | `src/features/filters/pinned/NumericSlot.tsx` | fix (batch 3) | Operator dropdown labels now via `t(opLabelKey(op))`; "Koşul" / "Min Değer" / "Max Değer" / "Değer" labels, placeholders, and per-control arias all keyed. |
| Filters | `src/features/filters/pinned/TextSlot.tsx` | fix (batch 3) | Button label ("Tümü" / "{{n}} seçili"), popover search placeholder, select-all / clear, loading / no-match / more-available states, clear-selection aria. |
| Modals | `src/features/query-builder/QueryBuilderModal.tsx` | fix (batch 2a → 7) | Modal chrome, kind tabs, labels, row-count-KPI shortcut, ExtraMetricsEditor — all keyed in 2a. Batch 7 closed the residual gap: aggregation dropdown options + auto-suggested widget title (`defaultTitle`) were leaking English via `AGGREGATION_LABELS`. Now resolve via `t(aggregationLabelKey(agg))` and `t('queryBuilder.defaultTitle.{simple,grouped}', {...})`. |
| Modals | `src/features/query-builder/WidgetSettingsModal.tsx` | fix (batch 2b → 7) | All chrome / chart-option / palette / pie-label / date-bucket UI keyed in 2b. Batch 7 closed the residual gap: y-axis title placeholder example + the two series-label `Field` labels were composing English via `AGGREGATION_LABELS`. Now use `t(aggregationLabelKey(...))`. |
| Modals | `src/features/value-groupings/ValueGroupingsModal.tsx` | fix (batch 2c) | Header, search placeholder, mode tag, Vazgeç/Uygula → `valueGroupings.*` + `common.*`. |
| Modals | `src/features/value-groupings/MapEditor.tsx` | fix (batch 2c) | Side headers, select-all / clear, search placeholder, group input, group card delete / member chip aria → `valueGroupings.map.*` (with `{{n}}` / `{{value}}` interpolation). |
| Modals | `src/features/value-groupings/BinEditor.tsx` | fix (batch 2c) | Column headers ("Min" / "Max" / "Etiket" kept abbreviated to fit narrow grid columns), bounds-note, fallback label + placeholder, row delete aria → `valueGroupings.bin.*`. Pruned speculative `intro` / `autoLabel` / `addBin` / `noBinsYet` keys the previous draft staged — the current editor has no such UI. |
| Modals | `src/features/column-settings/ColumnSettingsModal.tsx` | fix (batch 2d) | Title, close aria, search placeholder, no-match, per-column type / date-format selects with `{{column}}` aria interpolation, Vazgeç / Uygula → `columnSettings.*` + `common.*`. Module-level `TYPE_LABELS` collapsed into `t('columnSettings.types.<k>')` lookups; `DATE_FORMAT_LABELS` retained as a module constant because the values are pattern templates (`YYYY-MM-DD`, `GG.AA.YYYY`) that don't translate. |
| Modals | `src/features/filters/pinned/ManagePinnedFiltersModal.tsx` | fix (batch 2d) | Title, close aria, search, "Sıralama" / "Mevcut sütunlar" section headers, per-row move-up / move-down / remove arias with `{{name}}` interpolation, Vazgeç / Kaydet → `pinnedFilters.manage.*` + `common.*`. |
| Modals | `src/features/save-load/ImportReviewModal.tsx` | fix (batch 2d) | Title, summary paragraph (4 sentences with `{{n}}` interpolation; lost the inline `<strong>` on the counts but kept the accent/danger color cues via wrapping spans), error template, Vazgeç / Uygula, per-row "birebir eşleşme" suffix, "Önerilen eşleşme yok" empty option, "Atla" skip checkbox → `importReview.*` + `common.*`. |
| Shared | `src/i18n/locales/{tr,en}/common.json` | fix (batch 2d) | Promoted shared modal copy to `common.*`: `applying`, `searchColumn`, `noMatch`. Earlier modals now share these instead of duplicating per-namespace keys. |
| Compare | `src/features/compare/CompareConfigPanel.tsx` | audit | Already routes through `t('mode.panel.*')`. ✓ |
| Compare | `src/features/compare/CompareEmptyHint.tsx` | audit (batch 7) | Already routes through `t('compare.noDataA' / 'noDataB' / 'noDataBoth')`. ✓ |
| Upload | `src/features/upload/UploadButton.tsx` | audit | Routes through `t('upload.*')`. ✓ |
| Upload | `src/features/upload/UploadDropZone.tsx` | fix (batch 4) | Drop-zone aria, primary / secondary copy, and the unsupported-file error (with `{{fileName}}`) → `upload.dropZone.*` + `upload.unsupportedFile`. |
| Widgets | `src/widgets/WidgetContainer.tsx` | fix (batch 5) | Was already keyed except for the spinner overlay's `aria-label="Loading"` (English on a TR build) — moved to new `common.loading`. |
| Widgets | `src/widgets/DataTable.tsx` | fix (batch 5) | Period column header, no-rows empty state, all-columns-hidden recovery banner + show-all action, pagination nav aria + four pager labels + ‹ Önceki / Sonraki ›, column-visibility dropdown title + show-all / hide-all → new `dataTable.*` namespace. |
| Widgets | `src/widgets/ReloadButton.tsx` | fix (batch 5) | `aria-label` + `title` keyed under new `widgetActions.reload`. |
| Widgets | `src/widgets/CompareTableWidget.tsx` | audit | Routes through `t('compare.table.*')`. ✓ |
| Widgets | `src/widgets/{BarChart,LineChart,KpiCard}.tsx` | audit | Charts have no user-visible TR text in render (chrome is shared in WidgetContainer). ✓ |
| Widgets | `src/widgets/PieChart.tsx` | fix (batch 7 followup) | `pieShowTotal` overlay was hardcoded TR `Toplam: …` (text, `title`, and `aria-label`). Routed through `widgetSettings.pieTotalLabel` / `widgetSettings.pieTotalAria`. The segment / legend / tooltip / label paths were already keyed via `formatAxisLabel` (P9 follow-up `7c63af9`) and the `compare.pieUnsupported` banner. |
| Dashboard | `src/features/dashboard/Widget.tsx` | fix (batch 7) | Series-legend default (`metric` / `metric_N` names fed to ECharts) was composing English via `AGGREGATION_LABELS`. Threaded `t` through the `seriesNames` memo and switched to `t(aggregationLabelKey(agg))`; `t` joined the memo deps so legend names re-render on locale switch. |
| Dashboard | `src/features/dashboard/DashboardGrid.tsx` | audit (batch 7) | Pure layout — no user-visible strings. ✓ |
| Engine | `src/engine/widget-spec.ts` | fix (batch 7) | Added `aggregationLabelKey(agg)` helper mapping each `Aggregation` to `queryBuilder.aggregations.<agg>` — parallel to `opLabelKey` in `filters/column-types.ts`. `AGGREGATION_LABELS` kept as a non-translated fallback for non-React contexts (tests, worker, log output). |
| Export | `src/features/export/ExcelExportButton.tsx` | fix (batch 5 → 7) | Button chrome already keyed in batch 5. Batch 7 closed the residual gap: `buildSeriesNames` (used for the chart-data sheet's series column headers) was composing English via `AGGREGATION_LABELS`. Now takes `t` and routes through `t(aggregationLabelKey(...))`; passed in from the `buildWidgetExportSpecs(t)` caller. |
| Shared keys | `src/i18n/locales/{tr,en}/common.json` | fix (batch 7) | Added `queryBuilder.aggregations.{sum,avg,min,max,median,count,count_distinct}` (Toplam / Ortalama / Min / Maks / Medyan / Adet / Tekil Adet), plus `queryBuilder.defaultTitle.{simple,grouped}` and `queryBuilder.seriesDefault` templates. EN keeps the existing "of … by …" phrasing; TR uses a shorter `{{agg}} {{col}}` / `{{agg}} {{col}} ({{group}})` form. |

---

## Known follow-ups (deferred)

- **Excel sheet names** in `src/engine/build-export-workbook.ts` —
  `SHEET_TABLE = 'Veri'`, `SHEET_CHART_DATA = 'Grafik Verisi'`,
  `SHEET_CHARTS = 'Grafikler'`, plus the "Panoda grafik widgetı
  bulunmadı." fallback. Worker-side code with no `t` access; would
  need a `labels?: { sheetTable, sheetChartData, sheetCharts,
  noChartsMessage }` field threaded through `ExportRequest` →
  `buildExportWorkbook(input)`. Deferred because sheet names tend to
  be quasi-canonical in downstream workflows (users scripting against
  the exported xlsx). Worth a deliberate scope discussion before
  switching them per locale.

## Wording review notes (TR)

Collected while auditing — none yet, will fill per batch.

---

## i18n key conventions

- Use dotted namespaces matching the file's feature: `sidebar.button.*`,
  `filters.pinned.*`, `widget.settings.*`, etc.
- For dialog actions, reuse `common.apply` / `common.cancel` / etc.
  rather than per-modal duplicates.
- Pluralisation via i18next's `_one` / `_other` suffix where needed
  (Phase 10 only adds singular keys; pluralisation is its own pass).
