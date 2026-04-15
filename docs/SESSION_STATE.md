# Session State

**Updated:** 2026-04-15
**Current branch:** `phase/06-smart-features` (tip `df82b87` — Step 2 landed)
**Master tip:** `826ee12` — `merge: phase 05 polish (zoned layout, pagination, rAF resize)`

## Phase status

- **Phase 1 — Foundation & Data Pipeline:** ✅ merged
- **Phase 2 — Query Engine & State:** ✅ merged
- **Phase 3 — Core Widgets:** ✅ merged
- **Phase 4 — Filter System:** ✅ merged (`phase-04-complete`)
- **Phase 5 — Layout & Theming:** ✅ merged (`phase-05-complete` at `7e47c4d`), polish shipped at `826ee12`
- **Phase 6 — Smart Features:** 🚧 Steps 1–2 shipped (`a01fb21`, `df82b87`); Steps 3–6 pending

## Phase 5 polish (merged post-release)

Shipped on `fix/phase-05-polish`, merged into master as `826ee12`:

1. `feat(dashboard)` `4f91ed8` — hierarchical zoned layout. Three independent
   `ResponsiveGridLayout` instances (KPI / chart / static table); resize
   disabled; horizontal-only drag emerges naturally when widgets fit on a
   single row. Dexie bumped to v2 — `layouts` table split into `kpiLayouts`
   and `chartLayouts`; v1 data dropped (no prod data yet).
2. `feat(widgets)` `fb13dcd` — DataTable pagination. Replaced TanStack Virtual
   row virtualization with standard pagination at fixed 100 rows/page
   (no page-size selector). First/prev/next/last + "1–100 of N" indicator.
3. `perf(charts)` `9ff25d5` — rAF-throttled ECharts `ResizeObserver` so
   drag-induced resize events coalesce to one per animation frame.
4. `chore` `9f07280` — lint globals (`requestAnimationFrame`,
   `cancelAnimationFrame`) + `ReactNode` import fix in DataTable.

Gate checks at merge: `tsc --noEmit` 0 errors, `vitest run` 10/10 green,
`eslint .` 0 errors, `npm run build` succeeds (pre-existing chunk-size
warning only). Phase 6 branch rebased on new master without conflicts.

## Phase 6 delivery order

1. ✅ Profiling foundation (worker-side `profileDataset`) — `a01fb21`
2. ✅ Multi-select distinct-value filter (D-010) — `df82b87`
3. Column type override (D-009) — **next**
4. Value grouping — synonym mapping + numeric bucketing (D-009)
5. Query Builder UI — this also delivers the "add chart" UI the user asked about
6. Show SQL toggle

## Step 1 — shipped

- `src/engine/profiler.ts` — `ColumnProfile` type, `inferSemanticHint`,
  `buildProfileAggregateSql`, `buildSampleValuesSql`, `runProfileWithConnection`.
  Sampling-based: single-scan aggregate via `USING SAMPLE 10000 ROWS`
  collects null counts + `COUNT(DISTINCT)` per column; parallel top-20
  distinct-value query per column. Semantic hints: `date` (from sqlType),
  `id` (from name heuristic), `email` / `currency` / `country` via
  value-regex + narrow ISO-2 list, ≥90% ratio threshold.
- Worker RPC `profileDataset(datasetId)` with per-dataset cache and
  `invalidateProfile(id)` for Step 3 type overrides.
- `DatasetEntry.profile?: ColumnProfile[]` + `setDatasetProfile` action.
- `UploadButton` fires profiling in the background after `addDataset`
  (non-fatal on failure).
- 12 new unit tests (`tests/unit/profiler.test.ts`) — 22/22 total green.
- Gate: tsc 0, vitest 22/22, eslint 0, build ok.

## Step 2 — shipped

- `src/engine/distinct-values.ts` — pure `buildDistinctValuesSql`; 8 unit
  tests cover ordering, limit + 1, ILIKE, quote escaping, limit clamp.
- Worker RPC `distinctValues({source,column,search,limit})` returns
  `{values:[{value,count}],hasMore}`; `hasMore` detected via limit + 1.
- `ColumnFilterPopover` — 200 ms debounced search, scrollable checkbox
  list with count badges (D-013), select-all / clear, `and more` hint.
- `ByColumnFilter` — "+ By column" button → VARCHAR column picker →
  popover. Replace-in-place semantics so re-opening edits the existing
  chip rather than duplicating.
- `FilterChip` — compact numeric-only `"Column: N"` label for `in`
  (D-012). Non-`in` operators unchanged.
- Gate: tsc 0, vitest 30/30, eslint 0, build ok.

## Next concrete action

**Step 3 — column type override (D-009).** Per 06-plan.md §Step 3: per-column
settings popover (text / numeric / date + format); `DatasetEntry.overrides`
in the store; worker rebuilds typed view via `CREATE OR REPLACE VIEW`
with `TRY_CAST`; invalid values → NULL; invalidates profile + query cache.
Filter type-awareness in `FilterBar.opsForType` reads the overridden type.

## Open questions / blockers

1. Override entry point — per-column settings popover reachable from
   the `DataTable` column header, or from a new "Columns" panel in the
   dashboard header? (Plan says "column header / dashboard column list";
   pick one for the first pass.)
2. Date format picker — fixed menu (`ISO`, `DD.MM.YYYY`, `DD/MM/YYYY`,
   `DD-MM-YYYY`) matching `DATE_FORMATS` in the worker, or free-form
   `strptime` string? Fixed menu is safer; free-form is more powerful.
