---
name: Phase 9 — Comparison Mode
status: core scope shipped on branch, awaiting merge
branch: phase/09-comparison-mode
tip: 2181d7d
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

## Gate at tip (`2181d7d`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **222 / 222** passing (183 → 222 across the phase,
  +39 tests: mode-store 5, format-period 6, compare-bounds 9,
  build-compare-sql 11, compare-pivot 8)
- `eslint`: 0 errors
- `npm run build`: ok

## Out of scope (deferred for this phase)

1. **Winners / Losers widget kind.** Mid-phase the user agreed it
   should be a generic widget kind (`winners-losers`) that works on
   any (groupBy, metric) pair — top N items with biggest positive
   delta + bottom N with biggest negative delta. Sized as its own
   follow-up because the current widget catalog (kpi / bar / line /
   pie / table) ships independently and adding a sixth kind needs
   QueryBuilderModal updates + new render component + tests; not in
   the original D-020 scope. Tracked for a polish / Phase-10 branch.
2. **i18n full string sweep** — still its own future phase per
   user (D-028 + Phase 8 carve-out). Compare-mode adds ~30 strings
   in tr + en this phase (mode panel, granularity labels, month /
   quarter / half names, banner copy).
3. **Compare-mode export integration** — Excel / PDF still build
   from the normal-mode result shape. Compare-mode export is a
   small follow-up: surface the period column in sheet 1, render
   labelA / labelB on the cover page.
4. **Sparse-data UX nudges** — when the user picks a period that
   contains no data, the chart goes empty without explanation.
   Shippable (the period selectors show all years that exist), but
   a "Önceki dönemde veri yok" banner would be friendlier.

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

After merge, the natural follow-ups are:

- `polish/winners-losers-widget` — new widget kind matching the
  mockup's "Satışı Artan / Azalan" feature
- `polish/compare-export` — export polish for compare-mode
- The pre-existing i18n completion phase

Do **not** merge before user types `proceed`.
