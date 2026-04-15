# Session State

**Updated:** 2026-04-15
**Current branch:** `phase/06-smart-features` (tip: date range filter shipped on top of `95cb1a0`)
**Master tip:** `826ee12` — `merge: phase 05 polish (zoned layout, pagination, rAF resize)`

## Phase status

- **Phase 1 — Foundation & Data Pipeline:** ✅ merged
- **Phase 2 — Query Engine & State:** ✅ merged
- **Phase 3 — Core Widgets:** ✅ merged
- **Phase 4 — Filter System:** ✅ merged (`phase-04-complete`)
- **Phase 5 — Layout & Theming:** ✅ merged (`phase-05-complete` at `7e47c4d`), polish shipped at `826ee12`
- **Phase 6 — Smart Features:** 🚧 Steps 1, 2, 5 + date range filter shipped; type override, value grouping, Show SQL pending

## Phase 6 delivery order (revised)

1. ✅ Profiling foundation (worker-side `profileDataset`) — `a01fb21`
2. ✅ Multi-select distinct-value filter (D-010) — `df82b87`
3. ✅ **Query Builder UI (Step 5)** — `95cb1a0`
4. ✅ Date range filter (per-column From/To popover, DATE/TIMESTAMP mirror of `ByColumnFilter`)
5. Column type override (D-009)
6. Value grouping — synonym mapping + numeric bucketing (D-009)
7. Show SQL toggle

Ordering changed mid-phase: user prioritised the "add widget / add KPI"
experience over type override, so Step 5 landed before Steps 3/4.

## Step 5 — shipped

See `docs/phases/06-step-5-report.md` for the full write-up. Highlights:

- New `WidgetConfig` data model + Dexie v3 `widgets` table.
- `useWidgetsStore` (Zustand) seeds defaults on first dataset load and
  exposes `addWidget` / `removeWidget` / `loadForDataset`.
- `buildSpec` (in `src/engine/widget-spec.ts`) translates
  `WidgetConfig` + global filters into a `QuerySpec` with fixed metric
  alias `'metric'` and a deterministic `ORDER BY metric DESC` on
  chart widgets (D-014, D-015).
- `DashboardGrid` rewritten to render from `widgets[]` + `filters[]`;
  `computeZoneLayout` merges persisted RGL positions with auto-generated
  positions for newly-added widgets and drops stale entries.
- `WidgetContainer.onRemove` renders a × in the title bar; threaded
  through all four widget implementations via a small `Widget`
  dispatcher.
- `QueryBuilderModal` is the `+ Widget` entry point in the header.
  Aggregation options are constrained by the metric column's sqlType
  (numeric vs non-numeric).
- Gate: tsc 0, vitest 45/45, eslint 0, build ok.

## Next concrete action

**Column type override (D-009)** — per-column settings popover reachable
from the column header / dashboard column list. User picks target type
(text / numeric / date+format); worker rebuilds the typed view via
`CREATE OR REPLACE VIEW <id>__typed AS SELECT TRY_CAST(...)`. Override
persists on `DatasetEntry.overrides`, invalidates that column's profile
cache, and propagates into `opsForType` in `FilterBar`.

### Just shipped — date range filter

- `src/features/filters/ByDateFilter.tsx` — two-phase popover (column
  picker → From/To inputs) for DATE/TIMESTAMP columns. Emits a single
  `between` chip via `addFilter`; replaces the existing manual
  `between` filter on the same column instead of stacking.
- `FilterBar` gains the `+ By date` entry next to `+ By column`.
- Renders nothing when the active dataset has no date columns.
- No backend work — the worker already handles `between` on dates.
- Gate: tsc 0, vitest 45/45, eslint 0, build ok.

## Open questions / blockers

1. After date filter ships, ordering of remaining items:
   - (a) Column type override → value grouping → Show SQL, or
   - (b) Show SQL first (small) → type override → value grouping?
   Propose (a): type override unblocks value grouping naturally, and
   Show SQL is a late polish item.
