# Session State

**Updated:** 2026-04-27
**Current branch:** `phase/07-save-load-export` (tip `256fafe` — multi-sheet Excel workbook)
**Master tip:** `f992eb5` (`phase-06-complete` — merge pending user `proceed`)

## Phase status

- **Phase 1 — Foundation & Data Pipeline:** ✅ merged
- **Phase 2 — Query Engine & State:** ✅ merged
- **Phase 3 — Core Widgets:** ✅ merged
- **Phase 4 — Filter System:** ✅ merged (`phase-04-complete`)
- **Phase 5 — Layout & Theming:** ✅ merged (`phase-05-complete`)
- **Phase 6 — Smart Features:** ✅ merged (`phase-06-complete`)
- **Phase 7 — Save / Load / Export:** ✅ **shipped on branch, awaiting merge**

## Phase 7 — shipped

See `docs/phases/07-report.md` for the full write-up. Recap:

1. ✅ Versioned config export/import (`a406184` → `1979890` → `80f2c5b`)
2. ✅ Smart column mapping on import (D-022)
3. ✅ Excel export — multi-sheet upgrade (`b558762` → `256fafe`, D-023, D-026)
4. ✅ PNG export per chart (`432773e`)
5. ✅ PDF export whole-dashboard (`432773e`, D-021, D-024, D-025)

## Gate at tip (`256fafe`)

- `tsc`: 0 errors
- `vitest`: 132 / 132 green (75 → 132, +57 tests)
- `eslint`: 0 errors
- `build`: ok (pre-existing DuckDB chunk-size warning only; worker
  shrunk 1.5 MB → 547 kB after exceljs lazy-load, exceljs now its
  own 938 kB lazy chunk)

## Next concrete action

**Awaiting `proceed`** from user to close Phase 7:

1. `git checkout master && git merge --no-ff phase/07-save-load-export`
2. `git tag phase-07-complete`
3. Start Phase 8 — Polish & Hardening

Do **not** merge or tag before the user types `proceed`.

## Open questions / blockers

None. Show SQL toggle (Phase 6 carryover) still deferred — slot into
Phase 8 polish if time allows. No other blockers.

## Files touched this session

- `src/engine/build-export-workbook.ts` (new, 420 LOC, exceljs lazy-loaded)
- `src/store/table-vis-store.ts` (new — column visibility per dataset)
- `src/types/query.ts` (extended `ExportRequest` with widgets +
  chartImages + visibleColumns; new `WidgetExportSpec`, `ChartImage`)
- `src/widgets/DataTable.tsx` (visibility moved into store)
- `src/workers/query.worker.ts` (`exportFilteredRows` now drives the
  multi-sheet workbook)
- `src/features/export/ExcelExportButton.tsx` (snapshots chart images
  + builds widget specs before calling the worker)
- `tests/unit/build-export-workbook.test.ts` (new, 10 cases)
- `package.json` (added `exceljs@^4.4`; `fflate` removed — was unused)
- `docs/DECISIONS.md` (D-026 logged)
- `docs/phases/07-report.md` (new)
