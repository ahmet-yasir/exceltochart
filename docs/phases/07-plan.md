---
name: Phase 7 — Save / Load / Export
status: planning
branch: phase/07-save-load-export
base: master @ f992eb5 (phase-06-complete)
---

# Phase 7 plan — Save / Load / Export

The brief (§5 Phase 7) asks for five capabilities; grouped here into
three shippable steps so the branch can land incrementally and the
gate stays small.

## Scope from the brief

1. Dashboard config export/import as versioned JSON (include `version`
   field, write a migration stub).
2. Smart column mapping on import when columns mismatch (fuzzy match).
3. Excel export (filtered data, worker-side).
4. PNG export via ECharts `getDataURL({ pixelRatio: 2 })` —
   **never** html2canvas.
5. PDF export (jsPDF + SVG).

**Success criterion:** export a dashboard, wipe storage, reimport
with a different dataset, smart mapping works.

## Non-goals

- Re-uploading the raw XLSX/CSV alongside the dashboard config.
  Datasets stay local; imports match against whatever dataset the
  user has loaded in the current session.
- Syncing configs across devices / cloud storage. Export is a file
  download, import is a file upload. Offline-first, unchanged.
- Selective widget export. Whole-dashboard only in Phase 7; per-widget
  export can be a Phase 8 polish item if users ask.

## Delivery order

### Step 1 — Versioned config export / import (+ smart mapping)

The core of this phase. Everything else is "also export pixels" —
this is the part that actually changes the app's data model.

**Data model**

A `DashboardConfig` DTO (new file `src/types/dashboard-config.ts`):

```ts
export type DashboardConfig = {
  version: 1;
  exportedAt: string; // ISO
  /** Dataset fingerprint used for smart column mapping. Not a hash of
   *  the data — just the column list the export was built against. */
  sourceColumns: Array<{ name: string; sqlType: string }>;
  widgets: WidgetConfig[];
  pinnedFilters: string[];
  columnOverrides: ColumnOverrides;
  valueGroupings: Record<string, ColumnTransform>;
  layouts: {
    kpi: RGLLayoutItem[];
    chart: RGLLayoutItem[];
  };
};
```

Not included: active filter chips (ephemeral), active datasetId (gets
remapped on import), raw rows.

**Export path**

`src/features/save-load/export-config.ts` — pure function that reads
from the stores + Dexie and returns a `DashboardConfig`. UI button in
the sidebar (`Veri ayarları` section) downloads it via `<a download>`
+ `URL.createObjectURL(Blob)`. No worker involvement — it's all already
in memory.

**Import path**

1. Read file (FileReader → JSON.parse), validate `version === 1`
   (migration stub: unknown versions throw a friendly error for now).
2. Compute column diff against the current dataset's columns:
   - exact match by name → keep
   - missing column → offer best fuzzy match (Levenshtein + sqlType
     agreement) in a modal; user picks or skips the widget
   - unused column → ignored
3. Rewrite `WidgetConfig.groupBy` / `WidgetConfig.metric.column` /
   `PinnedFilter` entries / `ColumnOverrides` keys / `ValueGroupings`
   keys to the matched column names.
4. Write through to the existing stores + Dexie tables — everything
   downstream already rebuilds from those on change.

Fuzzy matcher lives in `src/features/save-load/column-match.ts` and
is unit-tested in isolation. Use a small Levenshtein impl (≈30 LOC)
— no new dependency.

**New Dexie version?** No. Phase 7 doesn't change on-disk shape;
import just writes to the existing v6 tables. Migration stub is a
`version` field on the JSON, not a Dexie migration.

### Step 2 — Excel export (filtered data)

Worker RPC `exportFilteredRows({ datasetId, filters, transforms })`.
Reuses the existing `buildSql` path, but projects `SELECT *` with
transforms applied so mapped labels land in the exported sheet. Uses
`xlsx` (already a dep) to build the workbook on the worker and
transfers an `ArrayBuffer` back for download.

Size cap: refuse > 1M rows with a clear error — the page is not the
right tool for that. The 1M row limit matches Excel's own cap.

Button lives next to the DataTable header ("Excel'e aktar") and in
the sidebar for dashboard-wide export.

### Step 3 — Chart export (PNG + PDF)

**PNG:** per-widget menu action. Calls
`chart.getDataURL({ pixelRatio: 2, backgroundColor: bg })` and
downloads directly. `bg` comes from the current theme token so the
PNG doesn't land with a transparent background (prints ugly on dark
theme). Disposal discipline preserved — no new instances created.

**PDF:** one-shot whole-dashboard export. Snapshots every widget via
`getDataURL`, then composes a multi-page PDF with `jspdf` (new dep).
Layout mirrors the current RGL layout proportionally on a landscape
A4 page. Table preview exported as the first page with column
headers only (rows stay in Excel — keeps the PDF small).

**New dep:** `jspdf@^2.5.2`. Flagged here; will ask before installing.

## File plan

```
src/types/dashboard-config.ts              new (DTO)
src/features/save-load/
  column-match.ts                          new (fuzzy matcher)
  export-config.ts                         new (store → DTO)
  import-config.ts                         new (DTO → store)
  SaveLoadButtons.tsx                      new (sidebar UI)
  ImportReviewModal.tsx                    new (column-diff review)
src/features/export/
  ExcelExportButton.tsx                    new
  ChartExportMenu.tsx                      new (PNG)
  DashboardPdfButton.tsx                   new (PDF)
src/workers/query.worker.ts                +exportFilteredRows RPC
src/engine/export-sql.ts                   new (SELECT * with transforms)
src/app/App.tsx                            wire new buttons
tests/unit/
  column-match.test.ts                     new
  export-config.test.ts                    new
  import-config.test.ts                    new
  export-sql.test.ts                       new
docs/phases/07-plan.md                     this file
docs/phases/07-report.md                   written at end
```

## Tests

- `column-match.test.ts`: exact / fuzzy / no-match cases; sqlType
  tie-breaker; empty / identical / unicode column names (TR chars).
- `export-config.test.ts`: round-trip — build a store state, export,
  re-import into an empty store, verify stores match.
- `import-config.test.ts`: version gate rejects `version: 2`; missing
  column → widget returned in "needs review" bucket; unused source
  column is ignored silently.
- `export-sql.test.ts`: `SELECT *` with transforms applied to the
  right columns; WHERE clause same shape as `buildSql`.

Target: 75 → ~90 tests at end of phase.

## Decisions to flag before implementation

1. **`jspdf` is a new dep.** Phase 7 is the only place it's used.
   Need approval before `npm install jspdf` (per CLAUDE.md "Installing
   any package not in the brief's tech stack").
   - Alternative: skip PDF in Phase 7 (brief calls it a must but it's
     the least-used export format) and revisit in Phase 8 polish.

2. **Import column-match UX.** Two options when a widget's column is
   missing from the current dataset:
   - (a) Show a modal listing each missing column with a dropdown of
     suggested matches; user confirms per-widget.
   - (b) Auto-apply best matches above some score threshold, only
     prompt for low-confidence ones.
   Proposing (a) — less "clever magic", user stays in control.
   Reversible via D-021 if we change our mind.

3. **Excel export limit.** 1M rows as the hard cap; warn at 500k
   ("büyük dosya, tarayıcı donabilir"). Propose this now to avoid
   surprise during Step 2.

## Risks

- **Fuzzy match quality.** Levenshtein alone isn't enough for
  languages where word order matters. Mitigation: restrict to
  single-column-name tokens, treat underscores/spaces as boundaries,
  tie-break on sqlType. If this proves flaky on a real import, we
  switch to token-set-ratio (still no dep).

- **PDF size.** A 12-widget dashboard exported at 2× pixel ratio can
  produce a > 10 MB PDF. Mitigate by downscaling to 1.5× for PDF
  specifically (PNG stays at 2× — it's the one the user chose).

## Phase gate

Standard: tsc 0, vitest green, eslint 0, build ok. Manual smoke:
export config → clear IndexedDB → import the same config → dashboard
rebuilds. Export XLSX → open in Excel → row count matches current
filter set. Export PNG of one chart → open image → renders correctly
with theme background.

## Out of scope (deferred)

- Show SQL toggle (Phase 6 deferral) — slot in after Step 1 if time
  allows, otherwise Phase 8.
- Import of XLSX/CSV alongside config — not in brief scope.
- Server-side storage, multi-user sharing — not in brief scope.
