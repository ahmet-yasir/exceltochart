# Session State

**Updated:** 2026-05-04
**Current branch:** `polish/p9-followups` (tip `c647371`)
**Parent branch:** `phase/09-comparison-mode` (tip `75e7f9d`, awaiting merge to master)
**Master tip:** `c14b2fb` (post-polish — phase 8 + p8-followups merged)

## Phase status

- **Phases 1 — 8:** ✅ all merged. Tags `phase-01-complete` … `phase-08-complete`.
- **Polish: Phase 8 follow-ups:** ✅ merged (no tag — polish branch).
- **Phase 9 — Comparison Mode:** ✅ shipped on `phase/09-comparison-mode`, awaiting merge.
- **Polish: Phase 9 follow-ups:** ✅ **shipped on `polish/p9-followups`, awaiting merge.**

## Polish: `polish/p9-followups` — what landed (this session)

User reported 8 issues after Phase 9 shipped. All closed across 7
focused commits. See `docs/phases/09-report.md` § "Polish:
`polish/p9-followups`" for the full write-up.

| # | Commit | Issue |
|---|---|---|
| 4 | `12be6b7` | Re-import `UpgradeError: Not yet support for changing primary key` — rewrote v7 → v8/9/10/11 PK migration the canonical Dexie way + boot-time recovery wipe |
| 6 | `ed57a6c` | Compare → Temizle freezes — invalidate `latestHash`, conditional setters, evict `compare:` cache prefix |
| 5 | `ce022c0` | Data preview empty in compare — `buildCompareSql` preview branch (`SELECT *` + period tag) |
| 2 | `69551cb` | Compare chart date format — pivot stringifies Date → ISO `YYYY-MM-DD` |
| 7 | `a003aae` | Karşılaştırma Tablosu — 5 cols (Cat / A / B / Fark / %); full-width section above chart RGL |
| 8 | `961183a` | Mode-locked widget kinds — disabled state + tooltip in QueryBuilderModal |
| 1+3 | `594108b` | `CONFIG_VERSION = 2` bundles both modes + compareConfig in JSON export; Excel stays active-mode |
| follow-up | `2e42d93` | Mode-toggle freeze in StrictMode — reverted ed57a6c's functional setters back to direct setters; dropped redundant `mode` dep on the effect (useCompare already covers it) |
| follow-up | `c647371` | Periodic ~60s freeze in compare mode (also reproducible in prod build) — ECharts 6 deprecated `grid.containLabel` and warned on every setOption; with 4 chart widgets re-rendering, console buffer flooded and DevTools blocked the main thread. Registered `LegacyGridContainLabel` to silence the warning while preserving behaviour |

## Gate at tip (`c647371`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **236 / 236** (was 225 at Phase-9 tip, +11 net)
- `eslint`: 0 errors
- `npm run build`: ok

## Next concrete action

**Awaiting `proceed`** to merge:

1. `git checkout phase/09-comparison-mode && git merge --ff-only polish/p9-followups`
2. `git checkout master && git merge --no-ff phase/09-comparison-mode`
3. `git tag phase-09-complete`

After merge, the natural follow-up is the pre-existing i18n
completion phase.

## Open future work

- `polish/winners-losers-widget` — superseded by p9-followups #7 (Karşılaştırma Tablosu redesign)
- `polish/compare-export` — superseded by p9-followups #1+#3
- i18n completion phase
- Operational verification (Lighthouse, 1M-row stress)

## Files touched this session

### #4 (`12be6b7`)
- `src/persistence/config-db.ts` — v7 PK rollback, v8/9/10/11 backup→drop→recreate→cleanup
- `src/app/main.tsx` — boot-time `ensureConfigDbOpens` recovery wipe

### #6 (`ed57a6c` + follow-up `2e42d93`)
- `src/hooks/useQueryResult.ts` — early-return latestHash invalidation; reverted to direct setters in `2e42d93` after the functional updaters double-fired in StrictMode and froze the dashboard on compare-mode toggle
- `src/store/compare-config-store.ts` — `clear()` invalidates worker cache
- `src/workers/query.worker.ts` — `lruInvalidate` matches `compare:` prefix too

### Periodic freeze (`c647371`)
- `src/hooks/useEChartsInstance.ts` — registered `LegacyGridContainLabel` so ECharts 6 stops emitting the `grid.containLabel` deprecation warning on every setOption (the flood was filling the DevTools console buffer and blocking the main thread after ~60 s of normal use)

### #5 (`ce022c0`)
- `src/engine/build-compare-sql.ts` — preview branch when no metrics + no groupBy
- `tests/unit/build-compare-sql.test.ts` — 5 new preview tests

### #2 (`69551cb`)
- `src/features/compare/pivot.ts` — `categoryKey` ISO-stringifies Date
- `tests/unit/compare-pivot.test.ts` — 1 new Date test

### #7 (`a003aae`)
- `src/widgets/CompareTableWidget.tsx` — 5-col layout with period labels from compareMeta
- `src/features/dashboard/DashboardGrid.tsx` — split compare-tables into full-width stack
- `src/i18n/locales/{tr,en}/common.json` — `compare.table.diffCol`

### #8 (`961183a`)
- `src/features/query-builder/QueryBuilderModal.tsx` — disabled state + title tooltip per mode
- `src/i18n/locales/{tr,en}/common.json` — `compare.disabledInCompare`, `compare.disabledInNormal`

### #1+#3 (`594108b`)
- `src/types/dashboard-config.ts` — v2 shape (`modes`, `compareConfig`, `LegacyDashboardConfigV1`)
- `src/features/save-load/export-config.ts` — both-modes builder + compareConfig serialization
- `src/features/save-load/import-config.ts` — v1 → v2 inline migration; per-mode applyImport
- `src/features/save-load/apply.ts` — exportDashboard reads both modes; persistImport writes both
- `src/features/save-load/SaveLoadButtons.tsx` — drops per-mode reads (apply now handles)
- `src/features/save-load/ImportReviewModal.tsx` — performImport signature lost mode arg
- `tests/unit/export-import-config.test.ts` — rewritten for new shape (15 → 20 tests)
- `tests/unit/build-export-workbook.test.ts` — Buffer import (eslint baseline cleanup)

### Docs (this commit)
- `docs/phases/09-report.md` — appended polish section
- `docs/SESSION_STATE.md` — this file
