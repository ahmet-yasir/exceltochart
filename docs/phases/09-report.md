---
name: Phase 9 — Comparison Mode
status: full scope shipped on branch, awaiting merge
branch: phase/09-comparison-mode
tip: cd49de2
base: master @ c14b2fb (post-polish)
---

# Phase 9 report — Comparison Mode

D-020's deferred feature, now end-to-end functional. Mid-phase the
user supplied a Bootstrap mockup that revised the UX (explicit Period
A vs Period B picker rather than auto-anchored "current vs prior");
plan was updated inline and the SQL / widgets followed.

## What landed (steps 1-4)

### Step 1 — Mode-aware data model (`a833a43`)

- Dexie v7 with synthetic `key` PKs (`${datasetId}|${mode}`) on
  layouts + pinnedFilters; widgets gain `mode` field with a
  `[datasetId+mode]` compound index. New `compareConfigs` table.
- v6 → v7 upgrade walks every existing row and stamps `mode='normal'`
  so prior dashboards land verbatim in normal mode.
- New `mode-store` (Zustand, persisted to `preferences`) — boot
  rehydrate via `initModeStore()`.
- Widgets / pinned-filters / layout stores all keyed on
  `(datasetId, mode)`; export/import flow threads mode through too.
- Sidebar `ModeToggle` component + compare-mode banner in the
  dashboard header.
- Compare mode starts empty (no widgets, no config) so the user
  configures it in step 2.

### Step 2 — Compare config panel (`5add73a`)

- New `CompareConfigPanel`: date column dropdown, granularity radios
  (Aylık / Çeyrek / Yarıyıl / Yıllık), explicit Period A vs Period
  B selectors with year + sub-period dropdowns, Karşılaştır /
  Temizle buttons.
- Year list auto-derived from the worker's new
  `getDateColumnYearRange` RPC.
- Persisted via `useCompareConfigStore` to the `compareConfigs`
  table.
- Banner upgrades from "no periods" to badge labels
  ("Mart 2025 vs Mart 2024 · order_date") once configured.
- `formatPeriod` helper for localized period labels.

### Step 3 — Compare SQL + worker RPC (`d498371`)

- `src/engine/build-compare-sql.ts` (pure builder): wraps a normal
  spec in an outer SELECT that filters to the union of period A
  and period B and tags rows with `__period__: 'A' | 'B'`.
- `src/engine/compare-bounds.ts` (extracted): `[start, end)` math
  for monthly / quarterly / semiannual / yearly with year-rollover
  correctness (Dec / Q4 / H2).
- Filters that target the comparison date column are dropped (the
  period windows replace them). Other user filters AND in.
- Worker RPC `executeCompareQuery(spec, config, labels)` with cache
  key prefix `compare:` so it doesn't collide with normal-mode
  results.
- `QueryResult.compareMeta` carries the user-facing period labels
  back to widgets.
- 20 new unit tests (compare-bounds 9, build-compare-sql 11).

### Step 4 — Widget rendering (`2181d7d`)

- `useQueryResult` dispatches to `executeCompareQuery` when in
  compare mode + config saved; cache key includes period selection.
- Pivot helpers: `pivotCompareRows` (rows → A / B series aligned by
  category) and `summarizeCompareKpi` (delta + percent).
- BarChart / LineChart: two series labeled with the period strings
  instead of the metric alias.
- KpiCard: headline = period A's value, delta line shows arrow +
  absolute delta + percent change with green/red coloring.
- DataTable: `__period__` column promoted to first position,
  rendered with period labels.
- PieChart: empty-state nudge in compare mode (pie comparisons
  aren't meaningful past 4-5 categories).
- 8 new unit tests for the pivot helpers.

## Decisions logged this phase

- **D-020** (revised) — Compare mode picks two periods explicitly
  rather than anchoring to the dataset's max date. Reproducible
  across reloads; reproducible across users sharing exports.

## Gate at tip (`cd49de2`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **225 / 225** passing (183 → 225 across the phase,
  +42 tests: mode-store 5, format-period 6, compare-bounds 9,
  build-compare-sql 11, compare-pivot 11)
- `eslint`: 0 errors
- `npm run build`: ok

## Phase 9 follow-ups landed on same branch

After step 4 the user requested three deferred items be folded
into Phase 9 rather than split into separate branches. All three
shipped:

### Sparse-data inline hint (`412f72b`)

`pivotCompareRows` now reports `hasA` / `hasB`. New
`CompareEmptyHint` component renders a small bottom-of-chart
ribbon when one or both periods have no rows. Wired into
BarChart and LineChart; KPI's existing '—' fallback covers it.

### Compare-mode export polish (`1eb7434`)

Sheet 2 ("Grafik Verisi") of the Excel export now matches the
on-screen comparison: per-widget data block gains a leading
"Dönem" column with the localized period labels.

- `WidgetExportSpec.compare` optional block carries date column +
  granularity + period A/B + labels
- ExcelExportButton populates the block when mode === 'compare'
  and a config is saved
- Worker's exportFilteredRows path branches per widget: compare
  widgets run buildCompareSql; normal widgets keep the cached
  executeQueryInner fast path
- buildExportWorkbook prepends the "Dönem" column (period A/B
  labels), shifting the rest of the block right by one
- Sheet 1 (Veri) and sheet 3 (Grafikler — chart PNGs) untouched

### Comparison Table widget kind (`cd49de2`)

New `WidgetKind = 'compare-table'`, named "Karşılaştırma Tablosu"
in the UI. Renders two side-by-side tables: top N categories with
the largest positive delta (Artanlar) and top N with the largest
negative delta (Azalanlar). Per the user's spec the kind only
appears in QueryBuilderModal when mode === 'compare', so it can
only ever live in compare-mode dashboards.

- WidgetKind union extended
- CompareTableWidget component (uses new `buildCompareDeltas`
  helper)
- Added to DashboardGrid's CHART_KINDS so it lands in the chart
  zone
- QueryBuilderModal's KIND_OPTIONS dynamically appends the kind in
  compare mode
- 3 new unit tests for buildCompareDeltas

## Still out of scope (deferred to other phases)

- **i18n full string sweep** — its own future phase per user
  (D-028 + Phase 8 carve-out). Compare mode adds ~40 strings in
  tr + en across this phase (mode panel, granularity labels,
  month / quarter / half names, banner copy, compare-table
  headers).

## Manual smoke checks (run before merge)

- Switch to compare mode; sidebar shows the panel.
- Pick a date column + monthly granularity, both periods, click
  Karşılaştır. Banner badges show period labels; bar / line / KPI
  widgets re-render with two series and a delta.
- Switch back to normal mode; original widgets + layout intact.
- Add a new chart in compare mode; it persists per-mode (switch
  to normal, it's not there).
- Reload the page; mode + compare config rehydrate correctly.

## Next concrete action

**Awaiting `proceed`** to close Phase 9:

1. `git checkout master && git merge --no-ff phase/09-comparison-mode`
2. `git tag phase-09-complete`

After merge, the natural follow-up is the pre-existing i18n
completion phase. All three originally-deferred items
(comparison table, export polish, sparse-data UX) shipped on
this branch.

Do **not** merge before user types `proceed`.
