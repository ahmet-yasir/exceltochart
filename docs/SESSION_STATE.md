# Session State

**Updated:** 2026-05-21
**Current branch:** `phase/13-audit-revisions` (tip `415947a` —
report commit follows this update)
**Parent:** `master` @ `6890c96`

## Phase status

- **Phases 1 — 12:** ✅ all merged + tagged (latest tag:
  `phase-12-complete`).
- **Audit + guides interlude:** ✅ merged on `master` as `9a9e2d4`.
- **Phase 13 — Audit Revisions:** ✅ **shipped 17/24 targets +
  partial P3, awaiting `proceed` to merge + tag.** 7 audit targets
  deferred to Phase 14 with rationale in `docs/phases/13-report.md`.

## What landed

See `docs/phases/13-report.md` for the full per-target log. Headline
numbers:

- **17 of 24** audit targets completed.
- **20 commits** (1 plan + 19 implementation).
- **Test count 273 → 328** (+55 new — config-db migrations,
  useQueryResult, excel-helpers incl. coerceToDate μs guard,
  applyOverrides semantics, filters-store + mergeDrilldown).
- Net production-line change ~flat: structural splits balance
  against dead-code removal and helper deduplication.
- Zero new runtime deps. Three new test-only devDeps
  (`fake-indexeddb`, `@testing-library/react`, `@testing-library/dom`).

## Targets deferred to Phase 14

R-5 (modal splits, 12-20 h), R-10 (profiler N+1, needs benchmark),
R-13/R-23 (PapaParse — needs brief amendment), R-15 (`main.tsx`
recovery UI — behavior change), R-17 (`usePinnedSlot` hook), R-21
(`useQueryResult` empty state shape), remaining P3 polish bundle.

## Gate at branch tip (`415947a`)

- `tsc --noEmit`: 0 errors
- `vitest run`: 328 / 328
- `eslint`: 0 errors (1 pre-existing warning from Phase 12)
- `npm run build`: succeeds

## Next concrete action

**Awaiting `proceed`** to:

1. `git checkout master && git merge --no-ff phase/13-audit-revisions`
2. `git tag phase-13-complete`

User pushes master to origin/main afterwards (GitHub Actions
redeploys via Phase 12's workflow).

## Files touched this session

- `docs/phases/13-plan.md` (new)
- `docs/phases/13-report.md` (new)
- `docs/SESSION_STATE.md` (this file, updated)
- `src/components/{LanguageSwitcher,ThemeSwitcher}.tsx`
- `src/themes/theme-config.ts`
- `src/i18n/index.ts`
- `src/app/{App,main}.tsx`, `src/app/DashboardNameInput.tsx` (new),
  `src/app/use-dashboard-lifecycle.ts` (new)
- `src/store/{dataset-store,compare-config-store}.ts`,
  `src/store/filters-store.ts` (new)
- `src/lib/{date-format,merge-drilldown}.ts` (new)
- `src/engine/sql-utils.ts`,
  `src/engine/{column-overrides,value-transforms,distinct-values,profiler}.ts`,
  `src/engine/pivots/{compare,breakdown}.ts` (relocated),
  `src/engine/excel/{helpers,types,table-sheet,chart-data-sheet,chart-images-sheet}.ts` (new),
  `src/engine/build-export-workbook.ts` (thin orchestrator now),
  `src/engine/build-sql.ts` (comment refresh)
- `src/widgets/{BarChart,LineChart,DataTable,KpiCard,CompareTableWidget,chart-axis-config}.tsx`,
  `src/widgets/use-category-chart-option.ts` (new)
- `src/workers/{query.worker,arrow-utils,cache,duckdb-handles,file-ingest,api}.ts`
  (worker now split across modules)
- `src/persistence/config-db.ts`
- `src/features/upload/{UploadButton,UploadDropZone,use-upload-handler}.tsx`
- `src/features/dashboard/Widget.tsx`
- `src/features/compare/CompareBanner.tsx` (new)
- `src/features/export/{chart-registry,compare-table-registry,create-registry,DashboardPdfButton,ExcelExportButton}.tsx`
- `src/features/filters/{FilterBar,pinned/PinnedFilterBar,query-builder/WidgetSettingsRightPanel,query-builder/QueryBuilderForm,pinned/ManagePinnedFiltersForm}.tsx`
  (renames)
- `src/hooks/useQueryResult.ts`
- Deleted: `src/components/{BasicTable,PrivacyIndicator}.tsx`,
  `src/lib/assert.ts`, `src/features/breakdown/category-key.ts`,
  `tests/unit/smoke.test.ts`
- New tests: `tests/unit/{config-db,useQueryResult,excel-helpers,dataset-store,filters-store}.test.{ts,tsx}`
- `package.json` / `package-lock.json` (3 new devDeps)
