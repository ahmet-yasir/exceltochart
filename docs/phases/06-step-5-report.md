---
name: Phase 6 Step 5 — Query Builder UI
status: shipped
branch: phase/06-smart-features
tip: 95cb1a0
---

# Step 5 — Query Builder UI (shipped)

User-editable widget grid is live. The dashboard is no longer hardcoded:
every KPI and chart is a `WidgetConfig` persisted per dataset, seeded
from sensible defaults, and rebuilt on demand via the `+ Widget` modal.

## Commits on the branch

| Hash | Message |
|---|---|
| `d61f567` | `docs: phase 6 step 5 plan (query builder UI)` |
| `0eee148` | `feat(widgets): add WidgetConfig type and widgets-store (Dexie v3)` |
| `0969495` | `feat(engine): add widget-spec translator (WidgetConfig → QuerySpec)` |
| `92a930c` | `feat(dashboard): render widgets from store with remove support` |
| `95cb1a0` | `feat(query-builder): add widget modal with type-aware aggregation picker` |

## What shipped

1. **`WidgetConfig` data model** — `id`, `datasetId`, `kind`, `title`,
   optional `groupBy`, single `metric` ({ column, aggregation }),
   optional `limit`. Filters are injected at render time from the
   global store; they are not part of the config.
2. **Dexie v3** — new `widgets` table (`id` primary key, `datasetId`
   index). v2 layout data preserved.
3. **`useWidgetsStore`** — Zustand store with `loadForDataset`,
   `addWidget`, `removeWidget`, `clear`. Seeds the default dashboard
   (2 KPI + 3 charts) the first time a dataset is loaded and has no
   persisted widgets.
4. **`buildSpec` translator** — maps a `WidgetConfig` + filters to a
   `QuerySpec` with a fixed `'metric'` alias; chart widgets get a
   deterministic `ORDER BY metric DESC` so top-N is stable. Covered by
   15 unit tests.
5. **`DashboardGrid` rework** — takes `widgets[]` + `filters[]`, splits
   KPI (4-col zone) from charts (2-col zone), and uses a new
   `computeZoneLayout` helper that merges persisted layout positions
   with auto-generated positions for newly-added widgets. Stale
   persisted items are dropped on next save.
6. **`WidgetContainer.onRemove`** — optional prop renders a compact `×`
   button in the title bar. Wired through `KpiCard`, `BarChartWidget`,
   `LineChartWidget`, `PieChartWidget` via a small `Widget` dispatcher.
7. **`QueryBuilderModal`** — portal dialog with widget-type buttons
   (KPI / Bar / Line / Pie), groupBy + metric column pickers, and an
   aggregation dropdown whose options come from
   `aggregationsForColumn(metricCol.sqlType)`:
   - Numeric columns unlock `sum | avg | min | max | median | count
     | count_distinct`.
   - Non-numeric columns are restricted to `count | count_distinct`.
   Title auto-fills from the selection until the user edits it.
   ESC + backdrop click dismiss.
8. **`+ Widget` button** in the header (next to the Upload button)
   opens the modal. Submission calls `addWidget` which persists and
   appends the new widget below the existing grid.

## User-visible changes

- KPI cards can now be **any aggregation on any column**. Example:
  upload a sales dataset → `+ Widget` → KPI → metric column `revenue`
  → aggregation `Sum` → title fills as "Sum of revenue" → Add.
- Charts can be grouped by **any column**. The old "always group by
  column 0" constraint is gone — the modal lists every column.
- Any widget can be removed with the × button in its title bar.
- New widgets persist per-dataset. Reloading the browser keeps
  everything, including user-arranged positions.

## Gate checks at tip (`95cb1a0`)

- `tsc --noEmit`: 0 errors.
- `vitest run`: **45 / 45** green (15 new in `widget-spec.test.ts`).
- `eslint .`: 0 errors (`crypto` added to globals).
- `npm run build`: succeeds; pre-existing chunk-size warning only.

## Decisions made during the step

- **Metric alias fixed to `'metric'`.** Keeps the widget React code
  stable — every widget reads `spec.metrics[0].alias` already, and a
  constant alias means the cache key is not sensitive to cosmetic
  relabeling. Noted as D-014 below.
- **Chart widgets include `ORDER BY metric DESC` automatically.**
  Without it, top-N via `LIMIT` is non-deterministic. Noted as D-015.
- **Default seeding keeps the pre-Step-5 dashboard shape** (2 KPI +
  3 charts) so returning users see something familiar on first upload.
  After seeding, the configs are just regular widgets — the user can
  delete them.
- **DataTable stays static.** Users don't ask for multiple tables; the
  preview table is wired in `App.tsx` as a `footer` on `DashboardGrid`.
- **No `edit widget` flow.** Remove + re-add is cheaper to build and
  the modal already seeds sensible defaults. Can revisit if users ask.

## What this closes from the Phase 6 plan

- ✅ **Step 5 — Query Builder UI**: complete.

Open items in Phase 6:
- Step 3 — Column type override (D-009)
- Step 4 — Value grouping (synonym mapping + numeric bucketing)
- Step 6 — Show SQL toggle
- Date range filter (D-010 extension the user asked for; Step B from
  the Step 5 kickoff discussion)

## Files touched

```
docs/phases/06-step-5-plan.md       (new)
docs/phases/06-step-5-report.md     (new)
src/types/widget.ts                 (new)
src/engine/widget-spec.ts           (new)
src/store/widgets-store.ts          (new)
src/features/dashboard/Widget.tsx   (new)
src/features/query-builder/QueryBuilderModal.tsx  (new)
tests/unit/widget-spec.test.ts      (new)
src/persistence/config-db.ts        (Dexie v3)
src/features/dashboard/DashboardGrid.tsx          (rework)
src/features/dashboard/default-layouts.ts         (rework)
src/features/dashboard/use-persisted-layout.ts    (rework)
src/widgets/WidgetContainer.tsx     (+ onRemove)
src/widgets/KpiCard.tsx             (+ onRemove)
src/widgets/BarChart.tsx            (+ onRemove)
src/widgets/LineChart.tsx           (+ onRemove)
src/widgets/PieChart.tsx            (+ onRemove)
src/app/App.tsx                     (wires widgets store + modal)
eslint.config.js                    (crypto global)
```
