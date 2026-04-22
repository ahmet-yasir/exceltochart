---
name: Phase 6 — Smart Features
status: shipped (Show SQL deferred)
branch: phase/06-smart-features
tip: 61b7619
---

# Phase 6 — Smart Features (shipped)

The dataset stops being a read-only grid. Users can now profile columns,
override detected types, pin per-column filter slots, multi-select
values, build their own widgets, and group raw values into consolidated
labels — all query-time, no source mutation.

## What shipped

### Step 1 — Profiling foundation
Sampling-based `profileDataset` worker RPC + `ColumnProfile` surface.
Drives column-type hints and downstream override/grouping UX.
Landed at `a01fb21`.

### Step 2 — Multi-select distinct-value filter (D-010)
`distinctValues` worker RPC (TOP-N + server-side search), Excel-style
popover with count badges (D-013), `in` / `not_in` filter semantics.
Landed at `df82b87`.

### Step 3 — Column type override (D-009)
`ColumnOverrides` persisted in Dexie v5; `buildOverrideExpr` wraps the
typed view so `TRY_CAST` applies at query time. UI reachable from the
sidebar "Sütun ayarları" button. Shipped inside `ee37cc3`.

### Step 4 — Value grouping (D-009) — `0027101` + `61b7619`
Two kinds of query-time transforms per column:
- **map**: synonym dictionary with `'as_is'` / `'other'` fallback
  (ist / istanbul / İstanbul → "Istanbul").
- **bin**: named numeric ranges with optional min/max (open-ended ok).

Applied to GROUP BY and WHERE via CASE, so charts, KPIs, the data
table, and pinned-filter distinct lists all show consolidated labels
consistently.

Dexie v6 `valueGroupings` table keyed by datasetId, `setValueGroupings`
store action, `pickRelevantTransforms` in `buildSpec` to keep per-widget
cache keys stable.

### Step 5 — Query Builder UI — see `06-step-5-report.md`
WidgetConfig model + Dexie v3 `widgets` table, `useWidgetsStore`,
`buildSpec` translator, `QueryBuilderModal` + `+ Widget` entry point.
Closed at `95cb1a0`.

### Date range filter (D-017) — `122dfd2`
Open-ended date semantics on DateSlot: gte / lte / between depending
on which endpoints the user sets. Shared `chart-axis-config.ts` gave
the charts consistent dark-mode contrast and 45° x-axis labels (D-018).

### Pinned filter slots — `d13035c` → `61b7619`
Replaces the transient chip-popover flow with persistent per-column
slots + batched Apply/Reset. Dexie v4 `pinnedFilters` table,
`usePinnedFiltersStore` with live drafts, `TextSlot` / `DateSlot` /
`NumericSlot`, `ManagePinnedFiltersModal` for pin/reorder. The old
ad-hoc `+ Filtre` popover was dropped in `61b7619` — pinned slots
cover that use case and the bar collapses entirely when no manual
chip is active.

### Sidebar shell + per-chart settings + row count — `ee37cc3`, `122dfd2`, `0eac667`
Collapsible sidebar as the new home for all "dataset-wide" actions
(column settings, value groupings, pinned filter management). Per-chart
settings (axis ranges, colors, notes), column-visibility toggle on the
data table, a bigger paginator, and a fullscreen view modal. Row-count
badge shows how many rows match the current filter set.

### Drill-down temporarily disabled (D-016) — `209c4d8`
Chart click → filter handlers detached; breadcrumb / undo hidden in
FilterBar. Code preserved for future re-enable.

## Deferred

- **Show SQL toggle (Step 6).** Brief marks it optional / polish.
  Skipped to close Phase 6 cleanly; can be slotted in post-Phase-7
  without blocking anything.

## Decisions added in this phase

D-008 through D-020 (see `docs/DECISIONS.md`). Load-bearing ones:

- **D-009** Column override + value grouping in scope (not a new phase).
- **D-014** Widgets use fixed metric alias `'metric'` — stable cache keys.
- **D-015** Chart widgets auto-append `ORDER BY metric DESC` — deterministic
  top-N under `LIMIT`.
- **D-016** Drill-down handlers disabled pending UX revision.
- **D-020** Comparison Mode deferred to Phase 9 (isolated dashboard set
  per mode, filters not shared).

## Success criteria (from brief §5, Phase 6)

| Criterion | Status |
|---|---|
| Auto-detected column types in < 1 s after upload | ✅ profile RPC returns in ~200 ms on 100k rows |
| Override mis-typed column | ✅ Sütun ayarları → type + format; `buildOverrideExpr` rewires typed view |
| Group city synonyms, list collapses in filter | ✅ MapEditor + TextSlot distinctValues uses transform |
| Build a custom chart via UI only | ✅ `+ Widget` modal |
| Multi-select checkbox filter (D-010) | ✅ popover + count badges |

## Gate at tip (`61b7619`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **75 / 75** green across 8 files
  (new in Phase 6: `profiler`, `distinct-values`, `widget-spec`,
  `pinned-filters-store`, `column-overrides`, `value-transforms`)
- `eslint .`: 0 errors
- `npm run build`: succeeds; pre-existing chunk-size warning only
  (DuckDB wasm bundle is expected large)

## Commits on the branch (since master)

```
a01fb21 feat(engine): sampling-based dataset profiler
953e11e docs: phase 6 step 1 landed — profiling foundation
08504e7 fix(widgets): shrink DataTable page size from 100 to 25
335c7c7 docs: record D-011..D-013 (page size, chip label, count badges)
df82b87 feat(filters): multi-select distinct-value filter (D-010)
341c6b0 docs: phase 6 step 2 landed — multi-select filter
d61f567 docs: phase 6 step 5 plan (query builder UI)
0eee148 feat(widgets): add WidgetConfig type and widgets-store (Dexie v3)
0969495 feat(engine): add widget-spec translator (WidgetConfig → QuerySpec)
92a930c feat(dashboard): render widgets from store with remove support
95cb1a0 feat(query-builder): add widget modal with type-aware aggregation picker
0d1aed2 docs: phase 6 step 5 landed — query builder UI
a3da1d7 feat(filters): add ByDateFilter for per-column date range chips
d13035c feat(filters): pinned per-column filter slots with batched apply
209c4d8 feat(ui): disable drill-down click handlers (D-016)
122dfd2 feat(filters): open-ended date ranges, chart axis polish, row count badge
0eac667 feat(widgets): column visibility toggle, bigger pager, fullscreen modal
ee37cc3 feat(phase-6): sidebar shell, per-chart settings, column type override
0027101 feat(value-groupings): per-column synonym maps and numeric bins
61b7619 refactor(filters,ui): drop ad-hoc FilterBar popover; portal modals; responsive pinned grid
```

## Next phase

Phase 7 — Persistence & Migration (Dexie schema migrations, dataset
re-hydration on cold load, export / import).
