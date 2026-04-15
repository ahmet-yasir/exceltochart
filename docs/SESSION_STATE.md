# Session State

**Updated:** 2026-04-15
**Current branch:** `phase/06-smart-features` (tip: pinned filter slots shipped on top of date-range filter)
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

### Just shipped — pinned filter slots

Replaces the transient `+ By column` / `+ By date` chip-popover flow
with persistent per-column filter slots, matching the dashboard-style
UX the user described (always-visible dropdowns + batched Apply).

- **Dexie v4** — new `pinnedFilters` table keyed by `datasetId`.
- **`usePinnedFiltersStore`** — holds the ordered pinned-column list
  and a per-column `drafts` map. Drafts are written live by slot
  components; nothing hits the global `filters[]` until Apply.
- **Slot components** under `src/features/filters/pinned/`:
  - `TextSlot` — inline multi-select dropdown using `distinctValues`
    RPC, "Tümü" / "N seçili" button label.
  - `DateSlot` — two `date` inputs emitting `between`.
  - `NumericSlot` — operator selector + one/two value inputs, reuses
    the existing numeric operators from `column-types.ts`.
- **`PinnedFilterBar`** — renders one slot per pinned column plus a
  batched **Uygula** / **Sıfırla** pair and a **Sütunları yönet**
  button. Apply button shows a `(N)` badge with dirty slot count;
  disabled while drafts match committed state.
- **`ManagePinnedFiltersModal`** — column search, checkbox pin/unpin,
  and up/down reordering. Saves through to Dexie.
- **`FilterBar`** now stacks two rows: pinned bar on top, drill-down
  chips + `+ Filtre` ad-hoc popover below. Strings translated to TR.
- **Removed:** `ByColumnFilter.tsx`, `ByDateFilter.tsx`,
  `ColumnFilterPopover.tsx` — superseded. Clean break, no BC shim.
- **Extracted:** `column-types.ts` — `isDateType`, `isNumericType`,
  `NUMERIC_OPS`, `DATE_OPS`, `TEXT_OPS`, `NULLARY_OPS`, `kindOf`,
  `parseValue`, `opsForType`. Shared by `FilterBar` and all slots.
- **Tests:** `pinned-filters-store.test.ts` (12 tests) covers
  `isEmptyDraft`, `draftsEqual`, `draftFromFilter`, `initialDrafts`.
- Gate: tsc 0, eslint 0, vitest 57/57, build ok.

### Earlier in this branch

- Date range filter (per-column From/To popover) — superseded and
  removed in the pinned-slots refactor, but the `between` backend
  path and the refactored type helpers came from that work.

## Open questions / blockers

1. After date filter ships, ordering of remaining items:
   - (a) Column type override → value grouping → Show SQL, or
   - (b) Show SQL first (small) → type override → value grouping?
   Propose (a): type override unblocks value grouping naturally, and
   Show SQL is a late polish item.
