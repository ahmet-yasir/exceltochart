# Phase 4 — Filter System · Plan

**Goal:** Implement a global filter system with a chip-based UI, supporting text, numeric, and date filters. Enable cross-filtering and drill-down interactions directly from chart clicks.

## 1. Architecture & State
- Add a global `filters` array to `useDatasetStore` (or a dedicated `useFilterStore`).
- **Cross-filter logic:** 
  - Filters on the *same* column are grouped with `OR` (e.g., `Category IN ('A', 'B')`).
  - Filters on *different* columns are grouped with `AND` (handled natively by the `QuerySpec.filters` array).
- Connect `App.tsx` (Dashboard) specs to reactively include these global filters.

## 2. Implementation Steps

### Step 1: State Management
- Extend `src/store/dataset-store.ts` to include `filters: FilterExpression[]`, `addFilter`, `removeFilter`, and `clearFilters`.

### Step 2: Global Filter Bar UI
- Create `src/features/filters/FilterBar.tsx`.
- Render active filters as chips.
- Provide a "Clear All" button.
- Implement a UI to manually add a new filter (column selector, operator, value).

### Step 3: Drill-down (Chart Clicks)
- Update `BarChart`, `LineChart`, and `PieChart` to listen for ECharts `click` events.
- When a user clicks a category (e.g., a specific bar), automatically dispatch `addFilter({ column: categoryKey, operator: 'eq', value: clickedValue })`.

### Step 4: Widget Integration
- Update `src/app/App.tsx` to inject the global `filters` array into the `QuerySpec` of every widget.
- Ensure rapid (<200ms) updates across all widgets when a filter chip is added or removed.

## 3. Success Criteria
- [ ] Filter bar displays chips for active filters.
- [ ] Clicking a bar in the BarChart updates the LineChart, PieChart, and DataTable instantly.
- [ ] Removing the chip resets all widgets to their unfiltered state.
- [ ] Cross-filter logic gracefully handles multiple selections.