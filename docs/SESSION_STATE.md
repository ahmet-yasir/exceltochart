# Session State

**Updated:** 2026-05-18
**Current branch:** `master` @ `8fe8012` (just merged `polish/p10-followups`)
**Parent for phase/11:** `master` @ pre-merge (`399a207`)

## Polish: P10 follow-up (2026-05-18, this session)

One-commit polish branch off master, merged via `--no-ff`:

- **Breakdown export fix** (`196a601`, merge `8fe8012`) — bar / line
  widgets with seri kırılımı were exporting raw `(primary × breakdown)`
  rows on sheet 2 with only `[groupBy, metric]` headers; the breakdown
  column was silently dropped. `WidgetExportSpec` now carries
  `breakdownBy` / `breakdownLimit` / `breakdownPrimaryLimit`, and
  `writeChartDataSheet` runs the same `pivotBreakdownRows` the chart
  uses — header becomes `[primary, ...topBreakdownValues]`, one row per
  category, plus a "Kırılım: `<col>`" subtitle row under the title.
  New i18n key `export.excel.breakdownLabel` (tr + en).

Gate at tip:
- `tsc --noEmit`: 0 errors
- `vitest run`: **273 / 273** (was 267 → +1 here, plus 5 not-listed-elsewhere)
- `eslint`: 0 errors

Phase 11 (`phase/11-ui-refresh`) is two docs commits ahead of the
pre-merge master and needs syncing with `master` before resuming.

## Phase status

- **Phases 1 — 9:** ✅ all merged + tagged.
- **Polish: Phase 9 follow-ups:** ✅ merged before this phase opened.
- **Phase 10 — Post-brief Fixes & UX:** ✅ shipped + merged into
  master via `399a207`. Steps 10 (multi-sheet Excel) and 12 (new app
  name) were withdrawn from scope at closeout.

## Phase 10 — what landed (this session)

27 commits on `phase/10-fixes` since master. See
`docs/phases/10-report.md` for the per-step write-up; the high-level
breakdown:

- **Critical bugs:** 1.1 (IndexedDB recovery, `ae9f428`), 1.3 (compare
  date alignment via CASE-shift in `build-compare-sql.ts`, `88123e3`),
  3.2 (investigation note in `docs/notes/partial-load-investigation.md`,
  `50692ea`). Step 1.2 (pie date) resolved without code — user
  confirmed the formatters were already correct on master.
- **UX:** 2 (pie limit + total, `4b6d709`), 3.1 (per-widget reload,
  `07654ef`), 5 (dashboard name, `2bccbbf`), 6 (drop "Eşleşmeyen
  değerler", `d7f38cc`), 7 (show-all UX, `221c783`), 8.1 — 8.4 (sidebar
  cleanup, `c6f42ea` + `bea3027` + `5d5cccb`), 11 (drop-zone landing,
  `535fa73`).
- **PDF Türkçe:** Step 4 — Roboto TTFs committed under
  `src/assets/fonts/`, registered with jsPDF VFS on click (`e1f17ef`).
  Decision D-030 documents why TTFs ship as committed assets.
- **i18n sweep:** Step 9 — 12 commits across 8 batches (1 → 8) plus a
  pie-total followup. Biggest find was the `AGGREGATION_LABELS`
  English-only map leaking into the Aggregation dropdown, auto-suggested
  widget titles, chart legends, and Excel chart-data headers. Resolved
  via a new `aggregationLabelKey(agg)` helper paralleling
  `opLabelKey` in `filters/column-types.ts`.

## 2026-05-15 follow-up batch (uncommitted on `phase/10-fixes`)

Seven items requested off-band after the phase-10 closeout. Implemented
on the same branch per user preference (no separate phase-11 branch).

1. **Compare-table export** — Excel sheet 2 now emits a winners +
   losers block per compare-table widget (reusing `pivotCompareRows` +
   `buildCompareDeltas` so the numbers match the on-screen widget
   exactly). PDF gets a dedicated page per compare-table rendered with
   native jsPDF text + lines (no html2canvas). New
   `src/features/export/compare-table-registry.ts` mirrors
   `chart-registry.ts` so the PDF button can read live snapshots
   without prop-drilling.
2. **Excel header yellow fill** — `styleHeaderCell` helper in
   `build-export-workbook.ts` applies solid `FFFFFF00` + bold to the
   Veri header row and every Grafik Verisi block header.
3. **Compare-table draggable** — moved from the static vertical stack
   into the chart RGL. `default-layouts.ts` now picks per-kind dims
   (compare-table = 2 × 10 cells); `computeZoneLayout` threads a
   `widgetKindById` map through `usePersistedLayout` → `DashboardGrid`.
4. **KPI compare-mode redesign** — extracted `CompareKpiBody` with a
   four-tier vertical hierarchy: period A label → big value → coloured
   delta pill → "vs labelB: refValue" reference line.
5. **Seri kırılımı (new feature)** — `WidgetConfig.breakdownBy` +
   `breakdownLimit`. `buildSpec` appends the breakdown column to
   `groupBy` and lifts the SQL row cap to 10 000 (the pivot truncates
   client-side). New `src/features/breakdown/{pivot,category-key}.ts`
   does the (primary × breakdown) → top-N series pivot. Bar + Line
   widgets render breakdown series when active. Query Builder + Widget
   Settings both expose the panel; mutually exclusive with
   `extraMetrics`.
6. **Y-axis title fix** — `grid.left = getYNameGap(...) + 4` (was
   `… - 22`). Short tick labels used to leave the rotated name at
   negative X.
7. **Pie total reactive to legend** — `PieChart` subscribes to
   ECharts' `legendselectchanged` event and recomputes the overlay
   total from only the visible segments.

### Files touched
- `src/types/widget.ts` — breakdownBy/breakdownLimit (item 5)
- `src/types/query.ts` — WidgetExportSpec kind + compareTableLimit, i18n compare-table strings (item 1)
- `src/engine/widget-spec.ts` — DEFAULT_BREAKDOWN_LIMIT + groupBy/limit/sort branch (item 5)
- `src/engine/build-export-workbook.ts` — yellow fill + compare-table block (items 1, 2)
- `src/features/breakdown/{pivot,category-key}.ts` — new (item 5)
- `src/features/export/compare-table-registry.ts` — new (item 1)
- `src/features/export/DashboardPdfButton.tsx` — compare-table pages (item 1)
- `src/features/export/ExcelExportButton.tsx` — exportable kinds + i18n (items 1, 2)
- `src/features/dashboard/{DashboardGrid,default-layouts,use-persisted-layout}` — per-kind dims threading (item 3)
- `src/features/dashboard/Widget.tsx` — pass breakdownBy/Limit + widgetId for compare-table (items 1, 5)
- `src/features/query-builder/{QueryBuilderModal,WidgetSettingsModal}.tsx` — Seri kırılımı UI (item 5)
- `src/widgets/BarChart.tsx` / `LineChart.tsx` — y-axis fix + breakdown series (items 5, 6)
- `src/widgets/CompareTableWidget.tsx` — registry registration (item 1)
- `src/widgets/KpiCard.tsx` — CompareKpiBody redesign (item 4)
- `src/widgets/PieChart.tsx` — legendselectchanged → reactive total (item 7)
- `src/i18n/locales/{tr,en}/common.json` — `queryBuilder.breakdown.*` keys
- `tests/unit/breakdown-pivot.test.ts` — new (+7 tests)

### Gate at tip
- `tsc --noEmit`: 0 errors
- `vitest run`: **267 / 267** (was 260 → +7 breakdown pivot)
- `eslint`: 0 errors

## Follow-up regression fixes after the docs-closeout

All shipped before the eventual merge; all came from this phase's own work:

- **`3820be3`** — compare-SQL `+(DATE, BIGINT)` binder error. Step
  1.3's `<date> + (DATE 'A' - DATE 'B')` resolved to BIGINT but DuckDB
  only has `+(DATE, INTEGER)`. Switched to precomputing the day diff
  in JS (`daysBetween` helper) and emitting an integer literal.
- **`c2f9366`** — DataTable collapsed to ~50 px when all columns were
  hidden, leaving the column-visibility dropdown dangling. Added
  `h-full` + `flex-1` so the body fills the widget regardless of
  visible-column count.
- **`3437f03`** — compare-mode charts grouped by the date column
  rendered raw epoch numbers on the X axis. `CAST(... AS DATE)` on
  the SQL side + epoch-aware `categoryKey` on the pivot side.
- **`4980c2f`** — DataTable dropdown drops the "Hide all" button (only
  show-all reset stays) and the recovery banner gets `min-h-[280px]`
  so the column-visibility checklist never clips past the widget edge.

## Gate at tip (`4980c2f`)

- `tsc --noEmit`: 0 errors
- `vitest run`: **260 / 260** (was 251 → +6 step 1.3 SQL, +3 compare-pivot epoch)
- `eslint`: 0 errors

## Next concrete action

**Awaiting `proceed`** to merge:

1. `git checkout master && git merge --no-ff phase/10-fixes`
2. `git tag phase-10-complete`

No phase-10 follow-ups remain in scope — Steps 10 and 12 withdrawn.
The next phase is whatever the user opens next (none planned).

## Open future work

- **Partial-load detector** — held until a user repro of "bazen grafikler
  eksik yükleniyor" lands. See `docs/notes/partial-load-investigation.md`.
- **Excel sheet names** — worker-side `Veri` / `Grafik Verisi` /
  `Grafikler` aren't yet routed through `t`. Quasi-canonical in
  downstream BI workflows, so changing them per locale needs explicit
  scope. Captured in `docs/i18n-audit.md` "Known follow-ups".
- **Operational verification** (Lighthouse, 1M-row stress) — never run.

## Files touched this session (chronological by step)

### Step 1.1 (`ae9f428`)
- `src/persistence/config-db.ts` — raw `indexedDB.deleteDatabase` recovery
- `src/app/main.tsx` — boot-time `ensureConfigDbOpens` recovery wipe

### Step 6 (`d7f38cc`)
- `src/features/value-groupings/MapEditor.tsx` — dropped "Eşleşmeyen değerler"

### Step 8.1 + 8.4 (`c6f42ea`)
- `src/components/Sidebar.tsx` — removed Depolama section, renamed Görünüm

### Step 8.2 (`bea3027`)
- `src/components/DevPanel.tsx` — unmount overlay from dashboard

### Step 8.3 (`5d5cccb`)
- `src/store/ui-store.ts` — single-open modal slot
- Each sidebar button wired to `closeAllModals()`

### Step 5 (`2bccbbf`)
- `src/store/dataset-store.ts` — `dashboardName` field + `effectiveDashboardName`
- `src/app/App.tsx` — header input
- `src/features/save-load/{export-config,build-export-workbook,DashboardPdfButton}.ts(x)` — filename

### Step 2 (`4b6d709`)
- `src/widgets/PieChart.tsx` — total overlay
- `src/features/query-builder/{QueryBuilderModal,WidgetSettingsModal}.tsx` — limitsiz checkbox

### Step 3.1 (`07654ef`)
- `src/widgets/ReloadButton.tsx` (new)
- `src/hooks/useQueryResult.ts` — public `reload()` + reloadKey

### Step 7 (`221c783`)
- `src/widgets/DataTable.tsx` — show-all / hide-all + recovery banner

### Step 11 (`535fa73`)
- `src/features/upload/UploadDropZone.tsx` — empty-state landing layout

### Step 9 i18n batches (`210af47` → `a185f2d`)
- `src/i18n/locales/{tr,en}/common.json` — every batch contributed keys
- `src/{components,features,widgets,app,engine}/**` — `t()` rewiring
- `src/engine/widget-spec.ts` — `aggregationLabelKey` helper
- `docs/i18n-audit.md` — file-by-file status map

### Step 1.3 (`88123e3`)
- `src/engine/build-compare-sql.ts` — CASE-shift for date column groupBy
- `tests/unit/build-compare-sql.test.ts` — 6 new tests

### Step 3.2 (`50692ea`)
- `docs/notes/partial-load-investigation.md` (new)
- `src/assets/fonts/README.md` (scaffold for step 4)

### Step 4 (`e1f17ef`)
- `src/features/export/DashboardPdfButton.tsx` — Roboto VFS registration
- `src/assets/fonts/Roboto-Regular.ttf` + `Roboto_Condensed-Bold.ttf` (binary)
- `eslint.config.js` — fetch / btoa / atob globals
- `docs/DECISIONS.md` — D-030
