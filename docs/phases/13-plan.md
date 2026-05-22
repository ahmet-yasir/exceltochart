# Phase 13 — Audit Revisions (zero-regression refactor)

**Branch:** `phase/13-audit-revisions` (off `master` @ `6890c96`)
**Phase opened:** 2026-05-21
**Goal:** Apply the 24 prioritized revision targets from
`docs/audit/03-revision-targets.md` (audit of 2026-05-21,
commit `9a9e2d4`) without changing any user-visible behavior.

User mandate: **"hiçbir işlev kaybı"** — every gate stays green, no
observable behavior changes, no scope additions, no silent stack
swaps.

---

## Non-negotiable rules for this phase

1. **Refactor only.** Allowed kinds of change:
   - structural split (file > 300 LoC into smaller modules)
   - DRY consolidation (duplicate helpers → single source)
   - dead code removal (verified unreferenced)
   - test additions (new tests for previously untested code)
   - rename / move (with all import sites updated in the same commit)
   - JSDoc / comment / dead-export cleanup
2. **Behavior-change moves require an explicit "behavior-change"
   commit** with a one-paragraph rationale. R-15 (main.tsx data-loss
   UX) and R-10 (profiler N+1, perf-sensitive) are the only foreseen
   ones. R-13 (PapaParse removal) touches `PROJECT_BRIEF.md` — needs
   user approval per §9.2.
3. **Full gate after every target**:
   ```
   npm run typecheck
   npm test            # vitest run --reporter=dot
   npm run lint
   npm run build
   ```
   Any red → revert that commit, diagnose, retry. Never advance with a
   red gate.
4. **Conventional commits, one logical change per commit.** Each
   target maps to 1 commit (or 1 small series with a parent thread).
   Commit subjects prefixed `refactor:` for structural moves,
   `test:` for new tests, `chore:` for dead-code removal, `fix:` for
   the behavior-change moves.
5. **No new runtime deps** unless audit calls for one. Audit only
   asks for one new **devDep**: `fake-indexeddb` (R-9).
6. **No new features.** If a target's audit description mentions
   "could also add X" → defer X out-of-scope.

---

## Target sequence

Ordered so test net comes before the moves it protects, and
low-risk visible wins come before large refactors.

### Group 1 — Test net (first, protects everything downstream)

| # | Target | Files | Est. |
|---|---|---|---|
| R-9 | config-db migration tests (v0→v11, v6→v11, corrupt-v7→v11) | `tests/unit/config-db.test.ts` (new), `package.json` (+`fake-indexeddb` devDep) | 4-5h |
| R-12 | `useQueryResult` tests + remove or document `eslint-disable` | `src/hooks/useQueryResult.ts`, `tests/unit/useQueryResult.test.tsx` (new) | 3-4h |

### Group 2 — Low-risk + visible wins

| # | Target | Files | Est. |
|---|---|---|---|
| R-14 | Delete dead modules: `BasicTable.tsx`, `PrivacyIndicator.tsx`, `lib/assert.ts` (+ `smoke.test.ts`) | `src/components/`, `src/lib/`, `tests/unit/` | 1h |
| R-4  | DRY `escId` / `escStr` into `sql-utils.ts`; consume from 4 callers | `src/engine/{column-overrides,value-transforms,distinct-values,profiler,sql-utils}.ts` | 0.5h |
| R-11 | New `src/lib/date-format.ts`; consolidate `categoryKey`, `isoFromEpoch`, `formatAxisLabel`, `formatDateLike` | `src/lib/date-format.ts` (new), `src/features/{breakdown,compare}/...`, `src/widgets/...` | 2h |

### Group 3 — Critical duplication (audit P0)

| # | Target | Files | Est. |
|---|---|---|---|
| R-1 | Extract `useCategoryChartOption` hook; collapse `BarChart` and `LineChart` shells | `src/widgets/use-category-chart-option.ts` (new), `BarChart.tsx`, `LineChart.tsx` | 3-4h |

### Group 4 — Data-correctness + brief compliance

| # | Target | Files | Est. |
|---|---|---|---|
| R-3 | Split `build-export-workbook.ts` into `engine/excel/*`; epoch μs guard in `coerceToDate`; move pivots to `engine/pivots/` | `src/engine/excel/{table-sheet,chart-data-sheet,chart-images-sheet,helpers}.ts` (new), `src/engine/pivots/` (new), `src/engine/build-export-workbook.ts` (slim re-export) | 5-7h |
| R-2 | Split `query.worker.ts` into `worker/{file-ingest,query-cache,api}.ts`; replace template-literal `${tableName}` with `escId(...)`; extract `toJsRow` helper; remove dangling JSDoc | `src/workers/...` | 4-6h |

### Group 5 — Structural splits (300-line rule)

| # | Target | Files | Est. |
|---|---|---|---|
| R-5a | `WidgetSettingsModal.tsx` (750) → 5 sub-forms | `src/features/dashboard/widget-settings/...` | 3h |
| R-5b | `QueryBuilderModal.tsx` (737) → 5 sub-forms | `src/features/query-builder/...` | 3h |
| R-5c | `DashboardPdfButton.tsx` (639) split | `src/features/export/pdf/...` | 2h |
| R-5d | `MapEditor.tsx` (461), `DataTable.tsx` (455), `ImportReviewModal.tsx` (419), `CompareConfigPanel.tsx` (408) | various | 4h |
| R-5e | `ExcelExportButton.tsx` (344), `import-config.ts` (343) | various | 1h |
| R-5f | `PieChart.tsx` (307) (post-R-1) | `src/widgets/PieChart.tsx` | 0.5h |
| R-6  | `App.tsx` (566) → `CompareBanner.tsx`, `DashboardNameInput.tsx`, `useDashboardLifecycle()` | `src/app/...` | 3-4h |
| R-7  | Upload `useUploadHandler()` hook; consume from `UploadButton` + `UploadDropZone` | `src/features/upload/...` | 1-2h |
| R-8  | Split `dataset-store.ts` → `useFiltersStore` + pure `mergeDrilldown` helper | `src/store/dataset-store.ts`, `src/store/filters-store.ts` (new), `src/lib/merge-drilldown.ts` (new) + tests | 3h |

### Group 6 — Behavior-change moves (require commits with rationale)

| # | Target | Files | Est. |
|---|---|---|---|
| R-15 | `main.tsx` — visible recovery screen for Dexie corruption (no silent wipe) | `src/app/main.tsx` | 2-3h |
| R-16 | `applyOverrides` explicit `delete updated.valueGroupings` + test | `src/store/dataset-store.ts`, new test | 0.5h |
| R-10 | Profiler N+1 → single CTE — **benchmark first**, abort if gain < 50 ms | `src/engine/profiler.ts` | 2-3h |

### Group 7 — P2 (small targeted refactors)

| # | Target | Files | Est. |
|---|---|---|---|
| R-17 | `usePinnedSlot(column, sqlType)` hook for the 3 slot components | `src/features/filters/pinned/...` | 2h |
| R-18 | Generic `createRegistry<TEntry>()` helper | `src/features/export/...` | 1h |
| R-19 | `Widget.tsx` `Record<WidgetKind, …>` dispatch table | `src/features/dashboard/Widget.tsx` | 1h |
| R-20 | `invalidateCompareCache(source)` RPC; tighten `compare-config-store.clear()` | `src/workers/...`, `src/store/compare-config-store.ts` | 1h |
| R-21 | `useQueryResult` "no compare config" empty state | `src/hooks/useQueryResult.ts` | 1h |
| R-22 | Rename misleading files: `ManagePinnedFiltersModal.tsx` → `…Form.tsx`, `QueryBuilderModal.tsx` → `…Form.tsx`, `WidgetSettingsModal.tsx` → `…RightPanel.tsx` | various | 0.5h |
| R-13 / R-23 | PapaParse removal **(requires PROJECT_BRIEF.md amendment — ask user first)** | `package.json`, `package-lock.json`, brief §3 | 0.25h |
| R-24 | Add `console.warn` to silent catches in `config-db`, migrations, `compare-config-store` | various | 0.5h |

### Group 8 — P3 polish (single bundled commit at end)

- `widget-spec.isTimeAxis ?: …` ternary union
- `widgets-store.buildDefaultWidgets` → `features/dashboard/`
- `LanguageSwitcher` use `SUPPORTED_LOCALES`
- Delete dead `LOCALE_STORAGE_KEY`
- Delete dead `THEME_LIST.label`
- `migrateLegacyKinds` once-flag
- `_resetWorkerClientForTests` → test-utils
- `'#,##0' / '#,##0.##'` numeric-format helper
- Merge `applyTableBorders` ↔ `applyTableBordersRange`
- Split unit tests > 250 LoC
- `widgets-store` proper legacy union
- Pin caret deps in `package.json` (after gate green)

**Total estimate:** ~50 hours.

---

## R-13 / PapaParse note

Brief §3 lists PapaParse but the codebase uses DuckDB `read_csv_auto`
exclusively. Two valid paths:

a) Remove the deps and amend brief §3 → "PapaParse" line out
   (requires user approval per §9.2 / §14).
b) Wire PapaParse into the worker for an actual purpose
   (rejected — adds runtime cost for no user-visible gain).

**Action:** when R-13 comes up in sequence, ask user explicitly
before touching `PROJECT_BRIEF.md`.

---

## Gate criteria per commit

Every commit on this branch must satisfy:

- `npm run typecheck` — 0 errors
- `npm test` — 273+ passing (count grows as new tests land — see
  R-9 / R-12 / R-8 / R-16)
- `npm run lint` — 0 errors
- `npm run build` — succeeds
- No new `any`, `@ts-ignore`, `eslint-disable` without inline reason
  and a documented plan to remove

R-1 / R-3 / R-2 / R-5 / R-6 / R-8 also require manual smoke (boot
the app via `npm run dev`, upload a sample CSV, switch modes, click
through every widget kind). The dev-mode smoke check is logged in
the relevant commit message.

---

## Branch + tag plan

- Work on `phase/13-audit-revisions`.
- On `proceed` (after all 24 targets land green): `git checkout
  master → git merge --no-ff phase/13-audit-revisions → git tag
  phase-13-complete`.
- User pushes `master` to `origin/main` manually.

---

## Next action

Start Group 1 / R-9. Steps:

1. Propose `fake-indexeddb` (devDep) for user approval.
2. Write `tests/unit/config-db.test.ts` covering:
   - fresh install lands at v11 with correct stores + keypaths
   - v6 → v11 upgrade preserves layout / pinned-filter rows under
     new synthetic keys
   - corrupt v7 (rows missing `mode`) recovers — rows get stamped
     `mode='normal'`
   - temp `_v8_*` stores are cleaned at v11
3. Run gate.
4. Commit `test(config-db): add migration tests for v0→v11 chain`.
