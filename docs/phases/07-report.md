---
name: Phase 7 — Save / Load / Export
status: shipped on branch, awaiting merge
branch: phase/07-save-load-export
tip: 256fafe
base: master @ f992eb5 (phase-06-complete)
---

# Phase 7 report — Save / Load / Export

All five brief items shipped, plus a multi-sheet Excel upgrade beyond
brief minimum. Phase gate is green.

## What landed

### 1. Versioned config export / import (`a406184` → `bc2485d` → `1979890` → `80f2c5b`)

- `DashboardConfig` DTO with `version: 1` field and migration stub.
- Export reads from the dataset / widgets / pinned-filter stores and
  writes a JSON blob via `<a download>`. No worker hop.
- Import validates `version === 1` (unknown versions throw a friendly
  error), diffs columns against the active dataset, and surfaces a
  review modal: every missing-column widget gets a dropdown of fuzzy
  matches; user confirms each one explicitly (D-022 — no auto-apply).
- Fuzzy matcher: token-aware Levenshtein with sqlType tie-breaker,
  Turkish case-insensitive (D-022 / `80f2c5b`). 15 unit tests.

### 2. Smart column mapping on import (same commits)

Per-widget review with column dropdowns. User can also hit
"sütunları eşleştir" to apply suggested matches in bulk, then edit.

### 3. Excel export (`b558762` → upgraded by `256fafe`)

Initial single-sheet implementation with `xlsx`, then replaced by a
3-sheet `exceljs` workbook (D-026):

- **Veri** — filtered table rows, projected to user-visible columns
  only. Hidden-column state lives in a new `table-vis-store` so the
  worker can read what the user has hidden in the DataTable.
- **Grafik Verisi** — per-chart aggregated data block, one per
  bar/line/pie widget.
- **Grafikler** — embedded chart PNGs (snapshotted main-thread via
  the chart registry from D-025).

Row caps from D-023 enforced (1M hard, 500k confirm). `exceljs` is
lazy-loaded inside `buildExportWorkbook` so the worker bundle drops
from 1.5 MB to 547 kB; `exceljs` becomes its own 938 kB chunk fetched
only on first export click.

### 4. PNG export per chart (`432773e`)

ECharts `getDataURL({ pixelRatio: 2, backgroundColor: bg })` from a
per-widget menu action. `bg` reads from the active theme's
`--color-bg` so the PNG doesn't land transparent on dark theme. No
new instances created — disposal discipline preserved.

### 5. PDF export — whole dashboard (`432773e`)

`jspdf` (D-021), lazy-loaded. Layout follows D-024: A4 landscape
cover page (dataset name, row count, generation date, active filter
chips) followed by one chart per page sized to fit. RGL-proportional
layout was rejected as illegible past ~6 widgets.

`html2canvas` and `dompurify` are aliased to a stub
(`src/lib/html2canvas-stub.ts`) so jsPDF's unused `doc.html()` path
doesn't drag ~200 kB of forbidden code into the bundle.

## Decisions logged this phase

- **D-021** `jspdf@^2.5` added (lazy-loaded) for PDF.
- **D-022** Config-import column mapping stays user-controlled — no
  auto-apply on high-confidence scores.
- **D-023** Excel export row caps: 1M hard, 500k warning.
- **D-024** PDF layout: cover page + one chart per A4-landscape page,
  not RGL-proportional.
- **D-025** Cross-cutting chart access via module-level registry.
- **D-026** `exceljs@^4.4` added (lazy-loaded) for the multi-sheet
  workbook upgrade. `xlsx` retained for the parser path only.

## Gate at tip (`256fafe`)

- `tsc --noEmit`: 0 errors
- `vitest run`: 132 / 132 passing (was 75 at end of Phase 6 — 57
  tests added)
- `eslint`: 0 errors
- `npm run build`: ok (only the pre-existing DuckDB chunk-size
  warning; new chunks: `exceljs.min` 938 kB, `jspdf.es.min` 358 kB,
  worker now 547 kB down from 1.5 MB)

## New / changed test files this phase

- `tests/unit/column-match.test.ts` (15 cases — fuzzy + sqlType
  tie-breaker + TR chars)
- `tests/unit/export-import-config.test.ts` (15 cases — round-trip,
  version gate, missing-column → review bucket)
- `tests/unit/export-sql.test.ts` (12 cases — SELECT \* with
  transforms, WHERE shape)
- `tests/unit/chart-registry.test.ts` (5 cases — register / unregister
  / list / replacement-on-id-collision)
- `tests/unit/build-export-workbook.test.ts` (10 cases — sheet order,
  table headers, integer / date numfmt, multi-series, image embed,
  empty-state placeholders, frozen header + autoFilter)

## Out-of-scope items deferred

- **Show SQL toggle** (Phase 6 deferral) — still not landed; can slot
  in during Phase 8 polish without blocking anything.
- **Per-widget config export** — explicitly non-goal in plan §Non-goals.
- **Re-uploading XLSX/CSV alongside config** — explicit non-goal.
- **Cloud sync / multi-user sharing** — explicit non-goal.

## Next concrete action

**Awaiting `proceed`** from user to close Phase 7:

1. `git checkout master && git merge --no-ff phase/07-save-load-export`
2. `git tag phase-07-complete`
3. Start Phase 8 — Polish & Hardening (a11y, i18n, error boundary
   per widget, IndexedDB quota monitoring, worker crash recovery,
   dev panel).

Do **not** merge or tag before the user types `proceed`.

## Open questions / blockers

None. Phase 7 gate is green; both deferrals are explicit and tracked.
