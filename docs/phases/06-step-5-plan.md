---
name: Phase 6 Step 5 — Query Builder UI
status: in-progress
---

# Step 5 — Query Builder UI

Delivers the "add chart/KPI from any column" experience. Closes user
requests 1 (widget grid is now user-editable) and 3 (custom metric +
aggregation on KPI cards).

## Scope

- User can **add** a widget (KPI / bar / line / pie) via a no-code modal
- User can **remove** any widget from the dashboard
- Widgets persist per-dataset in IndexedDB and restore on reload
- Default dashboard (2 KPI + 3 charts) is seeded on first dataset load
  and becomes just regular widget configs — user can delete / rearrange
- Preview DataTable stays **static** (not user-managed this step)
- Column type override (Step 3) and value grouping (Step 4) are out of
  scope; the modal infers aggregation options from the raw `sqlType`

## Data model

```ts
// src/types/widget.ts
type WidgetKind = 'kpi' | 'bar' | 'line' | 'pie';

type WidgetConfig = {
  id: string;              // uuid — also the react-grid-layout item key
  datasetId: string;
  kind: WidgetKind;
  title: string;
  groupBy?: string;        // charts only
  metric: { column: string; aggregation: Aggregation };
  limit?: number;          // charts only, default 10
};
```

Filters are **not** stored on the widget — they come from the global
filter state at render time (matches existing behavior).

## Persistence

Dexie bumped to **v3**: new `widgets` table, keyed on `id`, indexed on
`datasetId`. v2 data (layouts) preserved. No migration needed for
widgets — first load seeds defaults.

## Store

New `src/store/widgets-store.ts` (Zustand):
- `widgetsByDataset: Map<datasetId, WidgetConfig[]>`
- `loadForDataset(id)` — reads Dexie, seeds defaults if empty
- `addWidget(cfg)`, `removeWidget(id)`, `updateWidget(id, patch)` —
  all persist to Dexie

Parallel to `useDatasetStore` rather than merged — keeps concerns
separate and the dataset store stays slim.

## Widget → QuerySpec translation

Small pure function in `src/engine/widget-spec.ts`:

```ts
buildSpec(widget: WidgetConfig, filters: FilterExpression[]): QuerySpec
```

Maps widget kind to groupBy / metric shape the widgets already expect.
KPI: no groupBy, one metric. Charts: groupBy + metric + limit.

## Modal UX

`src/features/query-builder/QueryBuilderModal.tsx`:

1. Widget type — 4 buttons (KPI / Bar / Line / Pie). Icon + label.
2. Title — text input (auto-filled from selection, editable).
3. **GroupBy column** (charts only) — dropdown of all columns.
4. **Metric column** — dropdown of all columns.
5. **Aggregation** — dropdown. Options constrained by metric column type:
   - Numeric (`DOUBLE` / `BIGINT` / …): `sum | avg | min | max | median
     | count | count_distinct`
   - Non-numeric: `count | count_distinct` only
6. **Limit** (charts only) — number input, default 10.
7. Add / Cancel.

Title of the modal is the proposed widget title so user sees what will
appear on the dashboard.

Entry point: `+ Widget` button in the dashboard header (next to
`ThemeSwitcher`). Modal uses portal, dismiss on ESC + backdrop click.

## Dashboard integration

`DashboardGrid` no longer takes `kpi` / `chart` / `table` props directly.
Instead, takes `widgets: WidgetConfig[]` and a `filters` array, and
renders:

- KPI zone = all `kind === 'kpi'`
- Chart zone = all `kind in ('bar', 'line', 'pie')`
- Table zone = hardcoded DataTable (unchanged)

Each zone computes its own default layout items for widget ids that
don't yet have a persisted entry (appends at the bottom of the grid).

Remove button: add optional `onRemove` prop to `WidgetContainer` — tiny
× in the top-right of the title bar when provided. Clicking calls
`useWidgetsStore.removeWidget(id)` which also cascades into Dexie.

## Seeding defaults

First time `loadForDataset(id)` runs for a dataset that has no rows in
the `widgets` table:

- Insert two KPI widgets (count_distinct of cols[0], count of cols[1])
- Insert three chart widgets (bar / line / pie grouped by cols[0],
  count of cols[1], limit 10)
- If fewer than 2 columns, skip seeding — user can add manually.

IDs are generated per-seed so they become persistent regular widgets.

## Implementation order (commits)

1. `feat(widgets): add WidgetConfig type and widgets-store with Dexie v3`
2. `feat(dashboard): render widgets from store, seed defaults on first load`
3. `feat(widgets): add remove button to WidgetContainer`
4. `feat(query-builder): + Widget modal with type-aware aggregation picker`

## Tests

- `tests/unit/widget-spec.test.ts` — `buildSpec` for each widget kind
- `tests/unit/widgets-store.test.ts` — add / remove / seed logic

## Gate checks before commit

- `tsc --noEmit` 0 errors
- `vitest run --reporter=dot` all green
- `eslint .` 0 errors
- `npm run build` succeeds

## Out of scope for this step

- Edit existing widget (user removes + re-adds for now — cheaper)
- Sorting / secondary metrics
- Multiple metrics per chart
- Column type override (Step 3)
- Value grouping / numeric bucketing (Step 4)
- User-managed table widgets
