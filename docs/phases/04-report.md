# Phase 4 — Filter System · Report

**Branch:** `phase/04-filter-system`
**Commits:** `f80d048` (plan) → `5154db6` (wiring complete)

## What was built

### State Management (`dataset-store.ts`)
- `filters: FilterExpression[]` — global reactive filter array
- `drilldownHistory: FilterExpression[][]` — stack for undo
- `addFilter` — with cross-filter merge (same-column `eq` → `in`)
- `removeFilter` — by column + serialized value identity
- `clearFilters` / `undoDrilldown`
- Filters auto-reset on dataset switch or new dataset load

### Filter Bar UI (`features/filters/`)
- **FilterBar.tsx** — chip-based bar with:
  - Active filter chips (drilldown: accent color, manual: bordered)
  - Manual "add filter" popover (column selector, operator dropdown, value input)
  - "Undo drill-down" breadcrumb button
  - "Clear all" button
- **FilterChip.tsx** — formatted display per operator type

### Drill-down (Chart Clicks)
- `BarChart`, `LineChart`, `PieChart` all dispatch `addFilter` with `source: 'drilldown'` on ECharts click events
- Category key derived from `spec.groupBy[0]`

### SQL Generation (`query.worker.ts`)
- `buildCondition()` handles all 12 operator types: `eq`, `neq`, `gt`, `gte`, `lt`, `lte`, `contains`, `not_contains`, `in`, `not_in`, `between`, `is_null`, `is_not_null`
- Parameterized via `escVal()` (SQL injection safe for single-user client-side context)

### Widget Integration (`App.tsx`)
- `filters` from store injected into every `QuerySpec` (KPI, count, group, table)
- `useMemo` dependency includes `filters` → re-computes specs on any filter change
- `<FilterBar />` rendered above widget grid when dataset is active

## Success criteria

| Criterion | Status |
|---|---|
| Filter bar displays chips for active filters | ✅ |
| Clicking a bar in BarChart updates all other widgets | ✅ |
| Removing the chip resets all widgets to unfiltered state | ✅ |
| Cross-filter: same column merges to OR (`in`), different columns AND | ✅ |
| Breadcrumb + undo for drill-down history | ✅ |

## Gate checks

- `tsc --noEmit` — 0 errors
- `vitest run` — 6/6 passed
- `eslint src/` — 0 errors
