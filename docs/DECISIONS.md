# Decisions Log

> ADR-lite: one line per reversible decision. If it's load-bearing, expand
> with a short paragraph.

## 2026-04-10

- **D-001** Package manager: **npm** (matches brief §10.2 commands; lockfile is `package-lock.json`).
- **D-002** Node target: `.nvmrc` pinned to `20.18.0` (LTS). Local machine has Node 25.3.0 — Vite 6 supports both, `.nvmrc` is documentary.
- **D-003** Build tool: **Vite 6** with `@vitejs/plugin-react@4`.
- **D-004** `xlsx` distribution: npm `xlsx@0.18.5` (not SheetJS CDN tarball). Reason: reproducible lockfile, offline installs. Revisit if SheetJS-specific features are needed.
- **D-005** Phase 1 uses a **single worker** (`query.worker.ts`) for both parsing and DuckDB. Parser-worker split deferred until proven necessary.
- **D-006** DuckDB-WASM bundle: use **eh** (exception-handling) variant, assets resolved via Vite `?url` imports so no runtime CDN fetches occur.
- **D-007** `tsconfig.json` strictness: `strict: true`, `noUncheckedIndexedAccess`, `noImplicitOverride`, `exactOptionalPropertyTypes`, `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`.

## 2026-04-13

- **D-008** Type probe threshold: `PROBE_MIN_RATIO = 0.9`. A column is classified as numeric / date if ≥90% of non-empty canonical values parse. Rationale: tolerates pivot-table artefacts (`Genel Toplam`, `(boş)`) that would otherwise force a whole column to stay VARCHAR. Outliers become NULL in the typed view.

## 2026-04-14

- **D-009** Phase 6 scope extended (Plan A): add **column type override** (manual type reclassification with format picker) and **value grouping** (categorical synonym mapping + numeric bucketing via `QuerySpec.bins`). Rationale: requested to close filter-UX gap without opening a dedicated phase; both features sit naturally alongside existing Smart Features (profiling + Query Builder). Value grouping is query-time only — source data is never mutated.

- **D-010** Phase 6 scope further extended: add **multi-select distinct-value filter** UI for VARCHAR columns (Excel-style per-column popover with search + scrollable checkbox list). Backend already supports `in` / `not_in` operators; new work is a worker-side distinct-values query (TOP-N with total cardinality + server-side search fallback for high cardinality) plus a new `ColumnFilterPopover` component that produces a single `{ operator: 'in', value: [...] }` chip. Natural fit with value grouping — the checkbox list shows consolidated labels after synonym mapping is applied.

## 2026-04-15

- **D-011** `DataTable` page size reduced from 100 → 25. Rationale: 100 rows overflow typical widget height on the default grid layout; 25 keeps every page visible without scrolling inside the widget and matches common BI conventions.
- **D-012** Multi-select filter chip label format: **numeric-only** — `"Üretici: 3"`, not `"Üretici: 3 selected"`. Rationale: locale-independent, shorter chip.
- **D-013** Multi-select filter popover: **show a count badge next to each value** (Excel pivot style). Rationale: gives the user at-a-glance frequency so they can prioritise high-cardinality values before applying. The count already ships in the `distinctValues` RPC response — no extra round trip.
- **D-014** Query Builder widgets use a **fixed metric alias `'metric'`** rather than deriving one from the column + aggregation. Rationale: every widget reads `spec.metrics[0].alias` already, a constant alias keeps the cache key stable across cosmetic retitling, and avoids needing to rewrite consumers when a column is renamed.
- **D-015** Chart widgets built via the Query Builder auto-append `ORDER BY metric DESC`. Rationale: without an explicit sort, `LIMIT N` in DuckDB returns a non-deterministic top-N, which makes identical user selections render differently across reloads. KPIs are single-row so the sort is skipped there.

## 2026-04-17

- **D-016** Drill-down temporarily disabled. Chart click handlers removed from widget components; `useEChartsInstance` hook and `addFilter` with `source:'drilldown'` preserved in codebase. FilterBar hides drilldown chips and undo button. Rationale: user request to disable while UX is revised; code preserved for future re-enable.
- **D-017** DateSlot open-ended range semantics: if only start date is set, emit `gte` filter; if only end date, emit `lte`; if both, emit `between`. Previously both were required. Rationale: user-requested flexible date filtering.
- **D-018** Chart axis styling: shared `chart-axis-config.ts` provides theme-aware axis text colors (high-contrast for dark mode), `interval:0` + auto-45° rotation for x-axis labels, and ISO→DD.MM.YYYY date format on axes. Applied to BarChart, LineChart, PieChart.
- **D-019** Brief scope extension approved: collapsible sidebar, per-chart settings, new chart types (grouped bar, multi-line), pie customization, per-chart notes, row count indicator. To be implemented in a later batch after (A) polish package.

## 2026-04-21

- **D-020** **Comparison Mode deferred to Phase 9.** User requested a toggle in the left sidebar ("Mod" başlığı) switching between **Normal Mode** and **Comparison Mode** (monthly / 3-month / 6-month / yearly comparison on a chosen date column). The two modes are **fully isolated** — each has its own widget set and its own pinned filters; switching modes swaps the entire dashboard. Data model sketch: `WidgetConfig` and `PinnedFilterRecord` gain `mode: 'normal' | 'compare'`; Dexie queries filter by mode; RGL layout persisted per mode. Filter integration is per-mode (comparison mode's filters don't leak into normal mode and vice versa). **Deferred because** Phase 6 still has type override + value grouping + Show SQL pending, and Phases 7–8 follow; Comparison Mode warrants a dedicated phase rather than being slotted mid-Phase-6. Revisit after Phase 8 as **Phase 9: Comparison Mode**.

## 2026-04-22

- **D-021** **`jspdf` added to tech stack for Phase 7 PDF export.** New runtime dep (`jspdf@^2.5`). Confined to `src/features/export/DashboardPdfButton.tsx`; not used elsewhere. Rationale: the brief mandates PDF export and every browser-side alternative is either heavier (headless chrome), requires a server, or produces worse results (html2canvas — forbidden by brief §9). `jspdf` is ~50 kB gzipped and lazy-loaded so it doesn't sit in the initial bundle.
- **D-022** **Config-import column mapping stays fully user-controlled.** On import, every widget whose `groupBy` / `metric` references a column missing from the current dataset is listed in a review modal with a dropdown of suggestions; the user confirms every mapping or skips the widget. No auto-apply-on-high-confidence path. Rationale: users know their data better than any Levenshtein score — "auto-apply with a threshold" hides decisions and is the common source of silent corruption in BI tools.
- **D-023** **Excel export row cap: 1 000 000 hard, 500 000 warning.** Refuse above 1M (matches Excel's own .xlsx row limit); between 500k–1M show a confirm dialog warning the browser may stall. Rationale: the worker can hold a 1M row `ArrayBuffer` but the download blob + decompression in Excel itself is where the user actually hurts. Warning threshold is empirical — revisit if users push back.

## 2026-04-27

- **D-024** **PDF layout: cover page + one chart per A4-landscape page** (not RGL-proportional). Phase 7 plan §Step 3 sketched mirroring the dashboard's RGL layout proportionally on a single page; instead, the export uses a cover page (dataset name, row count, generation date, active filter chips) followed by one chart per page sized to fit. Rationale: a 12-widget dashboard rendered at RGL scale produces postage-stamp charts no one reads; the brief's success criterion is "renders correctly with theme background", and per-chart pages make every chart legible. RGL-proportional remains an option if users explicitly ask for a one-page summary.
- **D-025** **Cross-cutting chart access via a module-level registry**, not prop-drilling. `useChartRegistration(id, title, getInstance)` registers each chart on mount; `DashboardPdfButton` calls `listCharts()` to snapshot every live chart. Rationale: prop-drilling instances up to App.tsx would touch DashboardGrid + Widget + every chart component for one feature; a module Map keeps the change local to `src/features/export/`. Registry is reset between tests; stale unregisters from earlier mounts are no-ops if the entry has been replaced.

- **D-029** **Dev panel: top-right overlay, gated by `import.meta.env.DEV` or `?dev=1`.** Surfaces FPS (rAF-smoothed over 1 s), last-query duration, p95 across the worker's last 30 queries, cache hit rate + cache size, and JS heap usage when `performance.memory` is exposed (Chrome only — others render `—`). Worker counters live in `query.worker.ts` and are read via a new `getMetrics()` Comlink RPC every 1.5 s. Query-param gate beats keyboard shortcut (proposed alternative): scriptable, works on tablets, no chord conflicts. Always on in dev builds; off in production unless the user explicitly opts in.

- **D-028** **i18n: tr-default with browser-language detection, en as the second locale.** `i18next@^23` + `react-i18next@^14` (both in brief §3 stack — no new approval needed). Two locales bundled at build time as JSON catalogs (`src/i18n/locales/{tr,en}/common.json`); zero runtime fetches. `detectInitialLocale()` returns `'en'` when `navigator.language` starts with `en`, otherwise `'tr'` — TR wins ties because the codebase shipped TR-first and TR users are the majority. User overrides persist to Dexie (`preferences` table, key `locale`) and rehydrate on boot. Catalog completeness enforced by `tests/unit/i18n.test.ts`: keys must match across locales and interpolation placeholders must agree. Initial Phase-8 sweep covers sidebar, upload flow, widget chrome, storage panel, and the skip-to-content link; the rest of the strings remain TR-hardcoded and will land incrementally.

- **D-027** **Storage quota thresholds: warn at 80%, block at 95%.** `navigator.storage.estimate()` polled on app boot and after every upload; the StorageQuotaPanel in the sidebar surfaces a usage bar that turns yellow at 80% and red at 95%, and the upload button is disabled at ≥95% with an inline error nudging the user to "Tüm verileri temizle". Cleanup wipes the in-memory stores, drops the Dexie database (which Dexie auto-recreates), and terminates the worker so DuckDB tables in OPFS are released. Both thresholds are conservative — browsers can evict OPFS data silently above ~95%, and we'd rather refuse a new upload than have the active dataset disappear under the user. Per D-022 precedent, cleanup is user-driven (no auto-purge of oldest dataset). Tested via `tests/unit/storage-estimate.test.ts` (15 cases — pure threshold classifier + byte formatter).

## 2026-05-12

- **D-030** **Roboto TTFs committed as binary assets for the PDF export (Phase 10 step 4).** `src/assets/fonts/Roboto-Regular.ttf` + `src/assets/fonts/Roboto_Condensed-Bold.ttf` (~320 kB combined). jsPDF's built-in `helvetica` is a Type 1 PDF font without Turkish glyphs (ş / ğ / ı / İ / ç / Ö / Ü render as `□`). The npm font ecosystem moved to WOFF/WOFF2 (`@fontsource/roboto` v4 + v5, `roboto-fontface` — both checked) and jsPDF can only consume TTF. Tried adding `@fontsource/roboto` as a dep first; reverted on confirming v4 + v5 ship WOFF/WOFF2 only. Committing the two TTFs as assets avoids the WOFF2-decode tooling rabbit hole, keeps the install offline-clean, and the bytes live behind a Vite `?url` import so they only fetch (same-origin) when the user clicks Export to PDF. Bold face is the Condensed Bold variant — slightly tighter spacing than standard Bold but still in the Roboto family. Refresh path: download the latest Roboto static ZIP from Google Fonts and replace the two files (no build step).

- **D-026** **`exceljs@^4.4.0` added (lazy-loaded) for the multi-sheet Excel export.** Phase 7's brief-minimum Excel export uses `xlsx` (SheetJS) — single sheet, no formatting. The dashboard-export upgrade needs (a) cell borders + header bolding, (b) DuckDB DATE columns rendered as Excel-native dates with `dd.mm.yyyy` numfmt, (c) embedded chart PNGs on a third sheet. SheetJS's open-source build supports none of those (cell styling and image embedding are pro-only). `exceljs` is the standard browser-side alternative — ~700 kB minified, MIT licensed, zero runtime network calls. Confined to `src/engine/build-export-workbook.ts` and dynamically imported inside `buildExportWorkbook` so it only joins the bundle when the user clicks export (drops worker bundle from 1.5 MB → 547 kB). `xlsx` stays for the parser path. Alternatives weighed: ship without formatting (rejected — the export becomes unreadable past ~3 charts); fork SheetJS pro features (rejected — license risk); render to PDF only (rejected — Excel was specifically requested).
