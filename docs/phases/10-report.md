---
name: Phase 10 — Post-brief Fixes & UX
branch: phase/10-fixes
base: master @ 5e6a1ba (post phase-09-complete)
tip: 4980c2f
status: shipped, awaiting `proceed` for merge + tag; steps 10 + 12 withdrawn from scope
date: 2026-05-12
---

# Phase 10 report

The brief (Phases 1 — 8) shipped. Phase 9 (Comparison Mode, D-020) shipped
and tagged. Phase 10 was opened to absorb a backlog of fixes + UX work
that fell out of the Phase 9 smoke pass and day-to-day usage; **not in
the brief**, so each batch landed against an explicit per-step decision
captured in `docs/phases/10-plan.md` and the locked Q1/Q2/Q3 answers.

## What shipped

| Step | Commit(s) | Summary |
|------|-----------|---------|
| 1.1 | `ae9f428` | IndexedDB recovery — value-grouping "UpgradeError: Not yet support for changing primary key" surface. Boot-time `ensureConfigDbOpens` + raw `deleteDatabase` recovery wipe; the v7 → v8/9/10/11 PK migration ritual was already in place from p9 follow-up #4 but the actual blocker was a stale Dexie schema mismatch on the user's machine that needed a hard wipe. |
| 1.2 | (no commit) | Pasta-tarih — resolved during review: the formatters (`formatAxisLabel` / `formatBucketedDate`) already covered Date / ISO / number / bigint, and `Widget.tsx` threads `dateBucket` through. User confirmed the fix on master after a fresh pull — no additional work needed. |
| 1.3 | `88123e3` | Compare bar/line date alignment — CASE-shift in `build-compare-sql.ts` projects period B dates onto period A's calendar by `(A.start - B.start)` days when `groupBy[0] === config.dateColumn`, so the pivot overlays both periods on shared X-axis ticks. 6 new tests in `tests/unit/build-compare-sql.test.ts`. |
| 2   | `4b6d709` | Pie — limitsiz row option + optional "Toplam: N" overlay. |
| 3.1 | `07654ef` | Per-widget reload button (workaround). |
| 3.2 | `50692ea` | Root cause investigation note in `docs/notes/partial-load-investigation.md`. Four theoretical stuck-spinner windows identified; none reproducible from code review; recommended detector + guard once a repro lands. No behavioural change. |
| 4   | `e1f17ef` | PDF Türkçe karakter — `Roboto-Regular.ttf` + `Roboto_Condensed-Bold.ttf` committed under `src/assets/fonts/`, fetched via Vite `?url` and registered with the jsPDF VFS at click time. ş / ğ / ı / İ / ç / Ö / Ü now render correctly on the cover page + chart titles. Decision D-030 documents why TTFs ship as committed assets rather than an npm dep. |
| 5   | `2bccbbf` | User-editable dashboard name in the header + carried into JSON / Excel / PDF export filenames. |
| 6   | `d7f38cc` | Value-grouping editor — dropped "Eşleşmeyen değerler" fieldset per request. |
| 7   | `221c783` | Data preview — explicit show-all / hide-all controls + recovery banner. |
| 8.1 | `c6f42ea` | Dropped Depolama sidebar section (quota panel + clear-all). |
| 8.2 | `bea3027` | Unmounted FPS / heap overlay from the dashboard. |
| 8.3 | `5d5cccb` | Single-modal rule — opening any sidebar modal closes any prior. |
| 8.4 | `c6f42ea` | "Görünüm" → "Tercihler"; theme + locale grouped under it. |
| 9   | `210af47`, `9a11629`, `dbef749`, `cca3b2d`, `229dcb0`, `41a8863`, `a49a28f`, `46c9dc0`, `9997871`, `15f3e22`, `84f0c71`, `a185f2d` | i18n audit — 12 commits spanning sidebar, query builder, widget settings, value groupings, four modal families, filters, upload drop zone, widget chrome + exports, privacy / theme, aggregation labels (the agg-label leak was the biggest find — leaked English in dropdowns + auto-suggested titles + chart legends + Excel chart-data headers), pie-total overlay, and the dashboard-name input. Audit map fully populated in `docs/i18n-audit.md`. |
| 10  | **withdrawn** | Multi-sheet Excel — initially deferred at phase open, then withdrawn at closeout. App stays single-sheet-per-xlsx. |
| 11  | `535fa73` | Drop-zone landing screen replaces the centred-prompt empty state. |
| 12  | **withdrawn** | New app name — initially deferred pending user pick, then withdrawn at closeout. App keeps the `exceltocharts` label. |

## Follow-up fixes after the initial closeout

Two regressions surfaced when the user road-tested the freshly-merged
tip; both came from this phase's own work, both fixed before the
phase actually merged:

- **`3820be3`** — compare-mode chart grouped by the date column hit
  `Binder Error: No function matches the given name and argument types
  '+(DATE, BIGINT)'`. Step 1.3's `<date> + (DATE 'A' - DATE 'B')`
  expression resolved the inner subtraction to BIGINT but DuckDB only
  has `+(DATE, INTEGER)`. Switched to precomputing the day diff in JS
  and emitting an integer literal (`<date> + 365`), which also reads
  better in "Show SQL".
- **`c2f9366`** — DataTable empty-state regression from step 7's
  "all-columns-hidden" recovery banner. Banner pinned the body to
  ~50 px, leaving the column-visibility dropdown dangling. Pinned the
  table area to fill the widget vertically (`h-full` + `flex-1`) so
  the dropdown always has room.
- **`3437f03`** — second compare-date-axis regression. With Step 1.3's
  CASE expression in play, charts grouped by the date column rendered
  raw epoch numbers ("1656896000…") as X-axis labels. Root cause was
  two-layer: DuckDB's CASE-result Arrow encoding landed on JS as a
  numeric epoch (Date64 ms via bigint→number), and `pivot.ts`
  `categoryKey` only normalised `Date` instances, so numbers fell
  through to `String(value)` and the axis formatter couldn't parse
  them back as dates. Pinned the SQL output to DATE via
  `CAST(... AS DATE)` AND taught `categoryKey` to treat numbers /
  bigints ≥ 1e11 as epoch-ms (with a sub-threshold fallback so plain
  numeric categories stay untouched). +3 pivot tests.
- **`4980c2f`** — two small DataTable UX nudges from the same smoke
  pass: column-visibility dropdown drops the "Hide all" half (only
  the show-all reset stays), and the empty-state recovery banner gets
  `min-h-[280px]` so the dropdown's `max-h-64` checklist never clips
  past the widget edge when the grid row is short.

## Gate at tip (`4980c2f`)

- `tsc --noEmit`: **0 errors**
- `vitest run`: **260 / 260** (was 251 at phase-9-complete + p9-followups merge → +6 from step 1.3's compare-SQL tests, +3 from the compare-pivot epoch-handling tests)
- `eslint`: **0 errors** (added `fetch` / `btoa` / `atob` to the browser-globals allowlist for the PDF font helper)
- `npm run build`: **ok** (TTF assets ship as separate hashed chunks; jspdf bundle unchanged at 357 kB)

## Decisions added this phase

- **D-030** — Roboto TTFs as committed binary assets for the PDF export. npm font ecosystem moved to WOFF/WOFF2; jsPDF needs TTF; rather than a WOFF2-decode toolchain, the two TTFs live under `src/assets/fonts/` and load only on click via Vite `?url` import.

## Known follow-ups

- **Excel sheet names** — `SHEET_TABLE = 'Veri'`, `SHEET_CHART_DATA = 'Grafik Verisi'`, `SHEET_CHARTS = 'Grafikler'`, plus a "Panoda grafik widgetı bulunmadı." fallback all live worker-side in `src/engine/build-export-workbook.ts` and aren't currently routed through `t`. Threading a `labels?: {...}` field through `ExportRequest` → `buildExportWorkbook` would close this, but sheet names are quasi-canonical in downstream BI workflows so changing them per locale needs an explicit scope decision rather than a quiet flip.
- **Partial-load stuck-spinner detector + poisoned-worker guard** — held until a user repro of "bazen grafikler eksik yükleniyor" lands. See `docs/notes/partial-load-investigation.md`.

## Suggested next actions

1. `git checkout master && git merge --no-ff phase/10-fixes`
2. `git tag phase-10-complete`
