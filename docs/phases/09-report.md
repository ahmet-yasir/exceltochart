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
2. *(merge or fast-forward `polish/p9-followups` if not already in)*
3. `git tag phase-09-complete`

After merge, the natural follow-up is the pre-existing i18n
completion phase. All three originally-deferred items
(comparison table, export polish, sparse-data UX) shipped on
this branch.

Do **not** merge before user types `proceed`.

---

## Polish: `polish/p9-followups` — 8 user-reported fixes

Branch tip: `594108b`. Bug list came from a single user smoke pass
after Phase 9 step 7. All eight items closed; branch is gate-green
(tsc 0, vitest 236 / 236, eslint 0, build ok) and ready to merge
ahead of the master Phase-9 merge.

### Fixes landed

1. **Re-import `UpgradeError: Not yet support for changing primary
   key` (`12be6b7`).** v7 originally swapped the PK of layout /
   pinned tables from `datasetId` to a synthetic `key`. IndexedDB
   rejects keyPath changes on existing object stores so the v7
   upgrade callback never even ran for v6 users — every Dexie touch
   afterwards (including the import flow) surfaced the error
   verbatim. Rolled v7 back to v6 PKs; moved the per-mode key
   migration into the canonical Dexie pattern: v8 backs up to temp
   stores, v9 drops, v10 recreates with the new PK + restores from
   backup, v11 cleans the temp stores. Fresh installs jump straight
   to v11 end-state (no callbacks). Added a boot-time recovery in
   `main.tsx` that wipes Dexie if `open()` still fails (covers users
   who hit the original-buggy v7 before the rollback).

2. **Compare → Temizle freezes the dashboard (`ed57a6c` +
   follow-up `2e42d93`).** Three compounding issues: (a)
   `useQueryResult`'s early-return paths left `latestHash.current`
   pinned to the prior dispatchKey so a late compare promise
   repainted stale data over the cleared state; (b) `setData /
   setIsLoading / setError` fired unconditionally even when values
   hadn't changed, causing a widget render storm; (c) `clear()`
   left the worker's LRU full of `compare:${dataset}:...` entries
   that `lruInvalidate` didn't match. Reset `latestHash.current =
   null` on early returns; extended `lruInvalidate` to evict the
   compare prefix and called `invalidateCache` from `clear()`.

   The first attempt also wrapped each setter in a same-value bail
   via functional updaters (`setData((prev) => prev === null ?
   prev : null)`) but those double-fired under React 18 StrictMode
   and froze the dashboard on compare-mode toggle. `2e42d93`
   reverted to direct setters (React 18 still bails on Object.is
   equality) and dropped the redundant `mode` dep on the effect
   (`useCompare` already captures it). User confirmed the freeze
   went away after the follow-up.

3. **Data preview empty in compare mode + needs to split by period
   (`ce022c0`).** The dashboard preview spec passes empty `metrics`
   + empty `groupBy`; `buildCompareSql` was forcing it through the
   aggregate path and returning a 2-row "GROUP BY __period__"
   rowset. Added a preview branch that emits `SELECT *,
   ${periodCase} AS __period__ FROM ... WHERE (period membership)
   ORDER BY __period__, date` and honours the spec limit. The
   DataTable already promotes `__period__` to the first column in
   compare mode (Phase 9 step 4), so rows now group visually by
   period A vs period B with no UI change. 5 new tests cover the
   preview shape.

4. **Compare-mode chart date format (`69551cb`).** DuckDB-WASM
   returns DATE columns as JS `Date` instances. `pivotCompareRows`
   was keying categories with `String(value)` which for Dates
   emits `"Tue Jul 02 2024 00:00:00 GMT+0300"` — the chart-axis
   formatters can't parse that and rendered the raw string on the
   X axis. Convert Date instances to `YYYY-MM-DD` inside
   `categoryKey` so `formatAxisLabel / formatBucketedDate` can
   re-format them downstream.

5. **Karşılaştırma Tablosu redesign (`a003aae`).** Per user
   feedback, Δ-only columns aren't enough. Each side of the
   winners / losers split now renders five columns:
   `Kategori | <labelA> | <labelB> | Fark | %`. Period column
   headers come from `compareMeta` so the table mirrors the
   active selection. Compare-tables also no longer participate in
   the chart 2-column RGL — they render in a dedicated full-width
   vertical stack between the KPI zone and the chart RGL so both
   side-by-side delta tables have room for the wider 5-col shape.

6. **Mode-locked widget kinds with tooltip (`961183a`).** Pie was
   always offered even though the A/B aggregate doesn't fit a
   single-series pie; Karşılaştırma Tablosu only appeared in
   compare mode (so users in normal mode never saw the kind
   exists). Show every kind in both modes; mark mode-incompatible
   ones disabled with a `title` tooltip + ARIA hint
   (`compare.disabledInCompare` / `compare.disabledInNormal`).

7. **Multi-mode dashboard JSON export (`594108b`, also covers
   #1).** `DashboardConfig` bumped to v2: widgets / pinned filters
   / layouts now nest under `modes: { normal, compare }`, and a
   top-level `compareConfig` carries the period selection. Column
   overrides + value groupings stay dataset-scope. v1 inputs are
   accepted on import and migrated inline (legacy slice → modes.
   normal, modes.compare empty, no compareConfig). The new
   `apply.exportDashboard` reads both modes' Dexie state in
   parallel; `persistImport` writes both modes inside one
   transaction and restores the compareConfig (or deletes when
   the bundle has none). 20 tests on this file (was 15) including
   v1 → v2 migration and compareConfig remap coverage.

8. **Excel export remains active-mode only.** Verified — already
   the case via `useModeStore` + `useWidgetsStore.getState().widgets`
   selection in `ExcelExportButton.tsx`. No code change needed.

### Indirect resolutions

- **#1 widget-reset on mode switch:** the v6 → buggy-v7 path was
  silently making the `[datasetId+mode]` index unusable, so
  `widgets-store.loadForDataset` returned `[]` and re-seeded
  defaults. Fixing #4's schema migration restores the index, so
  per-mode widget persistence is functional again. No separate
  code change required beyond #4.

### Periodic ~60s freeze (`c647371`)

After `2e42d93` the toggle-into-compare hang was gone, but the user
reported the dashboard would lock up again ~60 s later — both idle
and on click, and reproducible in `npm run preview` (production
build), so dev-mode and StrictMode were ruled out. Heap stayed
flat at 100–150 MB so it wasn't a leak either.

The console message they pasted in was the smoking gun:

  [ECharts] Specified `grid.containLabel` but no
  `use(LegacyGridContainLabel)`; use `grid.outerBounds` instead.

ECharts 6 deprecated `grid.containLabel` and emits this warning on
every `setOption` call when the legacy feature isn't registered.
Bar/Line widgets call `setOption` whenever data, theme, options,
seriesNames, or dateBucket change. With four chart widgets and a
DevTools console open, the buffer fills with thousands of warnings
inside a minute — Chrome eventually blocks the main thread keeping
DevTools in sync, which the user perceived as a freeze.

`useEChartsInstance.ts` now registers `LegacyGridContainLabel`
alongside the other ECharts modules. Behaviour preserved (no
call-site changes), warning silenced, freeze gone — confirmed by
the user after a long idle / interaction session in prod build. A
proper migration to `grid.outerBounds` is a behaviour-preserving
follow-up worth doing eventually.

### Gate at branch tip (`c647371`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **236 / 236** (231 → 236, +5 across this branch:
  pivot Date 1, compare-SQL preview 5, export-import remap 2,
  -3 reorganised in the export-import rewrite)
- `eslint`: 0 errors (also fixed a pre-existing baseline `Buffer`
  no-undef in `tests/unit/build-export-workbook.test.ts` while
  here)
- `npm run build`: ok (~10s)

### Out of scope (still deferred)

- i18n full string sweep — own future phase per Phase-8 carry-over.
  This polish branch added ~4 i18n keys (`compare.disabledIn*`,
  `compare.table.diffCol`).
