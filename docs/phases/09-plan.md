---
name: Phase 9 — Comparison Mode
status: planning
branch: phase/09-comparison-mode
base: master @ c14b2fb (post-polish)
---

# Phase 9 plan — Comparison Mode

D-020's deferred feature, now scheduled. Brief sketch: a sidebar
"Mod" toggle switching between **Normal** and **Karşılaştırma**
(comparison) — fully isolated dashboards that share nothing
(widgets, layout, pinned filters) but live in the same dataset.

## Scope

Brief recap of D-020:

- Sidebar toggle ("Mod" başlığı) with two values: Normal, Karşılaştırma.
- Comparison mode lets the user pick a **date column** and a
  **granularity** — monthly, 3-month, 6-month, or yearly.
- Each mode has its own widgets, layout (RGL), and pinned filters.
  Switching modes swaps the dashboard wholesale.
- Filter integration is per-mode — chips in normal mode don't
  affect compare mode and vice versa.

## Non-goals

- Side-by-side mode rendering (one screen, two dashboards). The
  toggle swaps; it does not split the viewport.
- Custom anchor dates ("compare 2024-Q3 vs 2023-Q3"). The
  granularity picker compares the *current* period vs the *prior*
  period of the same length.
- Multi-period overlay (compare last 3 months as 3 series). Two
  series only — current and prior.
- Cross-dataset comparison. One dataset per dashboard, unchanged.
- Migration of existing exported configs to include mode metadata.
  Re-export after upgrading is acceptable (D-022 precedent — user
  stays in control of imports).

## Delivery order

### Step 1 — Mode-aware data model + sidebar toggle

The structural change. Lands first because everything else
depends on the schema being mode-aware.

**Dexie v7**
- `widgets` table: composite index `[datasetId+mode]` so loads can
  filter by mode without scanning.
- `kpiLayouts` / `chartLayouts`: primary key changes from
  `datasetId` to compound `[datasetId+mode]`. Both tables migrate
  every existing row with `mode='normal'` baked in.
- `pinnedFilters`: same compound key migration.
- New `compareConfigs` table: `{ datasetId, dateColumn, granularity, updatedAt }`
  (datasetId is PK; this is mode-scoped state, only relevant in
  compare mode).

Migration runs once on the user's machine. Idempotent — re-runs
are safe because the `mode` field already exists post-upgrade.

**State**
- New `src/store/mode-store.ts` (Zustand): `mode: 'normal' | 'compare'`,
  `setMode(next)`. Default `'normal'`. Persisted to the Dexie
  `preferences` table.
- `useWidgetsStore` / `usePinnedFiltersStore` / layouts persistence:
  scoped to `(datasetId, mode)` — switching modes re-runs the
  loader.
- `useDatasetStore.filters` and `drilldownHistory` reset on mode
  switch (filters are ephemeral, not persisted).

**UI**
- New `SidebarSection title="Mod"` with two radio-style buttons:
  Normal (default) / Karşılaştırma. Disabled when no dataset is
  active (the toggle has nothing to apply to).
- A small banner in the dashboard header when in compare mode
  ("Karşılaştırma modu — son N ay vs önceki N ay") so the user
  always knows which mode they're looking at.

**Tests**
- Schema migration test: open a v6 DB with sample rows, upgrade,
  assert every row has `mode='normal'`.
- Mode store: switch, persist, rehydrate.
- Compound-key Dexie reads: storing two widgets with the same
  `id` (one per mode) works and queries return the right one.

### Step 2 — Comparison configuration UI

Compare mode is empty after Step 1. Step 2 lets the user configure
*how* to compare.

- New `CompareConfigButton` + `CompareConfigModal` in the sidebar
  (only visible in compare mode).
- Modal lets the user pick:
  - **Date column** — dropdown of DATE / TIMESTAMP columns from
    the current dataset's schema. Required.
  - **Granularity** — `monthly` / `quarterly` (3-month) /
    `semiannual` (6-month) / `yearly`. Default `monthly`.
- Persisted to the new `compareConfigs` table on save.
- Until configured, compare-mode widgets render an empty state
  ("Karşılaştırma için tarih sütunu seçin") with a button that
  opens the modal directly.

**Tests**
- Modal disables Save when date column is empty.
- Round-trip persistence (save → reload → re-open → values intact).

### Step 3 — Comparison SQL + worker RPC

The query layer. Comparison rewrites a `QuerySpec` into a SQL that
returns *two* series — current period vs prior period of the same
length — labeled in a `period` column.

**SQL shape (sketch)**

```sql
WITH bounds AS (
  SELECT
    DATE_TRUNC('month', max(date_col)) AS curr_end,
    DATE_TRUNC('month', max(date_col)) - INTERVAL 1 MONTH AS curr_start,
    DATE_TRUNC('month', max(date_col)) - INTERVAL 1 MONTH AS prior_end,
    DATE_TRUNC('month', max(date_col)) - INTERVAL 2 MONTH AS prior_start
  FROM "src"
)
SELECT
  CASE WHEN date_col >= curr_start THEN 'current' ELSE 'prior' END AS period,
  groupBy_col,
  SUM(metric_col) AS metric
FROM "src", bounds
WHERE date_col >= prior_start
GROUP BY 1, groupBy_col
ORDER BY groupBy_col, period DESC;
```

Granularity drives the `INTERVAL` and `DATE_TRUNC`. Granularity
`yearly` swaps to `INTERVAL 1 YEAR` and `DATE_TRUNC('year', ...)`.

**File plan**
- `src/engine/build-compare-sql.ts` — pure builder, exported, with
  unit tests.
- `src/workers/query.worker.ts` — new `executeCompareQuery(spec, compareConfig)`
  RPC. Caches alongside the existing query cache; cache key prefix
  is `compare:` so it doesn't collide.

**Tests**
- All four granularities produce the expected SQL shape.
- Period boundaries land on `DATE_TRUNC`-aligned edges.
- Round-trip: spec without a date column throws a clear error.

### Step 4 — Widget rendering for comparison

The visual surface. Same widgets, but each chart now renders two
series.

- **BarChart / LineChart**: two series — `currentLabel` (e.g.
  "Mart 2026") and `priorLabel` ("Şubat 2026"). Legend visible by
  default. Color: accent + accent-muted, or two distinct theme
  swatches.
- **KPI**: shows current value, prior value, absolute delta, and
  % change. Up/down arrow + green/red coloring per delta sign.
- **DataTable**: gains a `period` column on the left. Sort by
  default groups current rows above prior.
- **Pie**: not meaningful in compare mode. Compare-mode pie
  widgets render an empty state nudging the user to switch chart
  kind.

**Refactor**
- Widget rendering currently consumes a `QueryResult`. We extend
  the result type with an optional `compareMeta?: { currentLabel, priorLabel }`
  field, populated only by `executeCompareQuery`. Widgets check
  `compareMeta` to decide whether to render the comparison UI.

**Tests**
- Snapshot the chart series structure for each kind under compare.
- KPI delta rendering: positive / zero / negative cases.

### Step 5 — Wiring + report

- Hook all widgets into the right RPC depending on mode (normal →
  `executeQuery`, compare → `executeCompareQuery`).
- Verify export still works in compare mode (Excel sheet 2
  "Grafik Verisi" should reflect compare data; PDF should label
  the cover page).
- Update i18n catalog with compare-mode strings (single locale
  TR is fine — full sweep deferred).
- Phase 9 report.

## File plan

```
src/persistence/config-db.ts              v7 schema + migration
src/store/mode-store.ts                   new
src/store/widgets-store.ts                +mode scoping
src/store/pinned-filters-store.ts         +mode scoping
src/components/ModeToggle.tsx             new
src/features/compare/
  CompareConfigButton.tsx                 new
  CompareConfigModal.tsx                  new
  CompareEmptyState.tsx                   new
src/engine/
  build-compare-sql.ts                    new (pure SQL builder)
  build-spec.ts                           +compareMeta if needed
src/workers/query.worker.ts               +executeCompareQuery RPC
src/types/query.ts                        +CompareConfig, +compareMeta
src/widgets/
  BarChart.tsx                            two-series under compare
  LineChart.tsx                           two-series under compare
  KpiCard.tsx                             delta rendering
  PieChart.tsx                            compare empty-state
  DataTable.tsx                           period column
src/app/App.tsx                           wire mode toggle + banner
tests/unit/
  build-compare-sql.test.ts               new (~12 cases)
  mode-store.test.ts                      new (~6 cases)
  config-db-v7-migration.test.ts          new (~3 cases)
  compare-rendering.test.tsx              new (~6 cases)
docs/phases/09-plan.md                    this file
docs/phases/09-report.md                  written at end
```

## Decisions to flag before implementation

1. **Compound Dexie keys vs filter-on-read.** Going with compound
   `[datasetId+mode]` for layouts / pinnedFilters because it keeps
   queries O(1) and the shape is naturally indexed. `widgets`
   stays object-shape (id is unique) but gains `mode` as a queryable
   index.

2. **Comparison anchor.** "Current period" = the most recent full
   period in the dataset (`DATE_TRUNC(granularity, max(date_col))`).
   "Prior period" = one granularity step earlier. Alternative was
   "rolling current" (today vs same-length window ago) — rejected
   because it gives different results depending on when the user
   looks, which is confusing in a tool the user reloads frequently.

3. **PieChart in compare.** Hides itself with a nudge instead of
   trying to render. A donut-with-inner-pie could work, but it's
   illegible past 5 categories and the brief never asked for it.

4. **i18n.** Compare-mode strings ship TR-only this phase. The
   full sweep is its own future phase; doing it inline here would
   block delivery.

## Risks

- **Migration foot-gun.** Compound-key changes mean v6 → v7
  upgrade rewrites every layout / pinnedFilter row. Mitigation:
  the migration writes `mode='normal'` for every existing row,
  unit-test covers v6→v7 round-trip on synthetic seed data.
- **Period boundaries on sparse data.** If the dataset only spans
  3 months and the user picks "yearly", the prior period is empty.
  UI shows "Önceki dönemde veri yok" rather than a misleading
  zero series.
- **Cache collisions.** Compare cache prefix `compare:` keeps it
  separate from the normal cache. Verified by extending the cache
  hit/miss tests.
- **Export integration.** Excel / PDF were built for a single-series
  result. Step 5 audits the export path; if compare-mode export
  is too large a slice, we ship Phase 9 without it and add a
  dedicated follow-up.

## Phase gate

Standard: tsc 0, vitest green, eslint 0, build ok. Manual:
- Switch to compare mode; sidebar shows the date-column picker.
- Pick a date column + monthly; the empty dashboard accepts a new
  widget; the widget renders two series with a visible legend.
- Switch back to normal mode; original widgets + layout intact.
- Save / load: re-importing a normal-mode config doesn't
  accidentally land in compare mode.

Tests target: 183 → ~210 by end of phase.

## Out of scope (still deferred)

- i18n full string sweep — own future phase.
- Comparison Mode export polish — fall back to normal-mode export
  if Step 5's audit shows it's a meaningful slice.
- Lighthouse / heap-leak / 1M-row stress measurement — manual.
