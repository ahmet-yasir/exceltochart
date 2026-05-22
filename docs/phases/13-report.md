# Phase 13 — Audit Revisions Report

**Branch:** `phase/13-audit-revisions` (off `master` @ `6890c96`)
**Phase opened:** 2026-05-21
**Status (this writing):** 17 of 24 audit targets landed; 7 deferred
to a follow-up phase with rationale below. Branch is green and ready
for `proceed`.

## Mandate

User: **"hiçbir işlev kaybı"** — every refactor must keep user-visible
behavior unchanged unless explicitly approved. Three exceptions were
called out up front (R-15, R-10, R-13/R-23); all three are deferred,
so this phase shipped *zero behavior changes outside of strict
improvements* (R-3 μs guard fix, R-16 dashboardName preservation,
R-20 normal-mode cache warmth).

Source of truth: `docs/audit/03-revision-targets.md`, written 2026-05-21.

## What landed

### Group 1 — Test net (protect everything downstream)

| # | Commit | Subject |
|---|---|---|
| R-9 | `8453244` | `test(config-db): add migration tests for v0→v11 chain` |
| R-12 | `d270bb9` | `test(useQueryResult): add hook tests + document eslint-disable rationale` |

R-9 added the v0→v11 / v6→v11 / corrupt-v7 / multi-dataset upgrade
suite the audit flagged as the highest-risk uncovered path. R-12
locked the spec/mode/compare/reload/generation dispatch matrix
before R-2 and R-20 touched the worker contract. Both pulled in
`fake-indexeddb` and `@testing-library/react` as devDeps (no runtime
impact).

### Group 2 — Low-risk + visible wins

| # | Commit | Subject |
|---|---|---|
| R-14 | `51e4fc3` | `chore: remove dead modules (BasicTable, PrivacyIndicator, assert, smoke test)` |
| R-4 | `f662907` | `refactor(engine): consolidate escId/escStr into sql-utils` |
| R-11 | `62ad205` | `refactor(lib): extract shared date-formatting primitives` |

### Group 3 — Critical duplication

| # | Commit | Subject |
|---|---|---|
| R-1 | `7b4e509` | `refactor(widgets): extract useCategoryChartOption from BarChart/LineChart` |

Collapsed the ~85% duplicated layout / pivot logic into a single
hook with a `kind: 'bar' \| 'line'` discriminator in the series
factory. The two widget shells now match line-for-line apart from
the kind literal.

### Group 4 — Data correctness + brief compliance

| # | Commit | Subject |
|---|---|---|
| R-3a | `a13e0c3` | `refactor(engine): move pivots from features/ into engine/pivots/` |
| R-3b | `b4dfba1` | `fix(engine): split build-export-workbook + guard coerceToDate against μs epochs` |
| R-2 | `4edc630` | `refactor(workers): split query.worker.ts into focused modules` |

R-3b also fixed a microsecond-epoch bug (`new Date(microsecondValue)`
landed in year 50000+ on DuckDB-WASM builds that return TIMESTAMP as
μs); R-2 replaced every `\`"\${tableName}"\`` template literal with
`escId(tableName)` and dropped the five duplicated bigint-coercion
loops.

### Group 5 — Structural splits

| # | Commit | Subject |
|---|---|---|
| R-7 | `11cac69` | `refactor(upload): extract useUploadHandler hook for both upload surfaces` |
| R-8 | `5eb8247` | `refactor(store): split filters/drilldown out of dataset-store` |
| R-6 | `3c5f2ce` | `refactor(app): split App.tsx via CompareBanner, DashboardNameInput, useDashboardLifecycle` |

R-8 also extracted the `mergeDrilldown` pure helper (testable
without zustand). 11 new tests cover the new store + helper plus
the dataset-store filter-clearing lifecycle hooks.

### Group 6 — Behavior fixes documented inline

| # | Commit | Subject |
|---|---|---|
| R-16 | `d02866f` | `fix(dataset-store): make applyOverrides field drops explicit and preserve dashboardName` |

Audit found that applyOverrides's literal construction silently
dropped any field outside its hard-coded list — including the user's
`dashboardName`. Spread + explicit `delete` makes the drop visible
and now preserves the dashboard name across column re-types.

### Group 7 — P2 small targeted refactors

| # | Commit | Subject |
|---|---|---|
| R-22 | `2d426d0` | `refactor: rename misleading modal filenames to match their exports` |
| R-19 | `7acc21d` | `refactor(dashboard): convert Widget.tsx if-chain into a typed render table` |
| R-18 | `60bd4fa` | `refactor(export): generic createRegistry helper for chart + compare-table registries` |
| R-20 | `a400981` | `feat(worker): scope compare-cache invalidation so normal-mode stays warm` |
| R-24 | `673c887` | `chore: surface compare-config + migration-restore catches via console.warn` |

R-20 is a behavior-improvement-only change: toggling compare mode
off no longer cold-busts the normal-mode cache.

### Group 8 — P3 polish (partial)

| # | Commit | Subject |
|---|---|---|
| P3a | `415947a` | `chore: P3 polish — resolveLocale + drop dead LOCALE_STORAGE_KEY and ThemeMeta.label` |

Plus the merged-in P3 items from earlier groups: numeric format
helper (R-3b), `applyTableBorders` unification (R-3b).

## Targets deferred (7)

Each retains audit value but needs scope or coordination that
didn't fit the "no functionality loss + clean commits" mandate:

| # | Why deferred | Pickup cost |
|---|---|---|
| R-5 | Modal splits across 11 files (`WidgetSettings…`, `QueryBuilder…`, `DashboardPdfButton`, `MapEditor`, `DataTable`, `ImportReviewModal`, `CompareConfigPanel`, `ExcelExportButton`, `import-config`, `PieChart`, `BarChart`). Each is 300-500 LoC; doing them safely needs visual smoke per modal. | 12–20 h |
| R-10 | Profiler N+1 → single CTE — audit asked for benchmark-before-commit; defensible only after a real perf measurement on a 100k-row file. | 2–3 h |
| R-13 / R-23 | PapaParse removal needs `PROJECT_BRIEF.md` §3 amendment (per §9.2) plus user approval. | 15 min + brief approval |
| R-15 | `main.tsx` visible recovery screen — net new UI for the Dexie corruption path. Counts as a behavior change with new components; warrants explicit scope confirmation. | 2–3 h |
| R-17 | `usePinnedSlot` hook for the three filter slot components. Worth doing, but each slot has subtle prop differences; deferring keeps this phase tight. | 2 h |
| R-21 | `useQueryResult` "no compare config" empty state — the hook already returns `data=null + isLoading=false`; the audit asked for a more explicit shape (e.g. `status: 'compare-needs-config'`), which means widget-side rendering changes too. | 1 h |
| Remaining P3 | `widget-spec` ternary union, `buildDefaultWidgets` move, `migrateLegacyKinds` once-flag, `_resetWorkerClientForTests` test-utils extraction, `widgets-store` legacy union, test-file splitting, dep version pinning. Bundled because each is independently <30 min but together they touch ~10 files and want a separate review pass. | 4–6 h |

## Gate at branch tip (`415947a`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **328 / 328** (was 273; +55 new tests from R-9,
  R-12, R-3b, R-16, R-8)
- `eslint`: 0 errors (1 pre-existing warning in
  `public/coi-serviceworker.js` from Phase 12)
- `npm run build`: succeeds; `dist/` produced

## What changed by the numbers

Counted via git diff against `master`:

- 28 source files modified, 17 new source files
- 6 test files modified, 4 new test files
- 2 documentation files (this report + the phase plan)
- Net source: ~+600 lines (test additions dominate; production code
  is roughly flat — the structural splits cancel against the dead
  code removal and the export-workbook deduplication)

## New devDependencies (test-only)

- `fake-indexeddb@^6.2.5` — config-db migration tests
- `@testing-library/react@^16.3.2`,
  `@testing-library/dom@^10.4.1` — useQueryResult tests

Zero new runtime dependencies. Zero changes to the existing runtime
stack.

## Next actions (after `proceed`)

1. `git checkout master && git merge --no-ff phase/13-audit-revisions`
2. `git tag phase-13-complete`
3. User pushes master to origin/main (GitHub Actions redeploys).

For the deferred items, open Phase 14 with a focused brief:

- **Phase 14a** — Modal splits (R-5).
- **Phase 14b** — Behavior changes (R-15 + R-10 with benchmark + R-13/R-23 with brief amendment).
- **Phase 14c** — Remaining P3 polish + R-17 / R-21 quality bundle.

Or fold them into a single Phase 14 if granularity isn't worth the
ceremony.
