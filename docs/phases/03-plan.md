# Phase 3 — Core Widgets

## Goal

Build the widget framework and four core widget types. Each widget
subscribes to a `QuerySpec` via `useQueryResult` and renders
aggregated data. ECharts instances are managed with strict dispose
discipline.

**Success criterion:** dashboard with 1 KPI + 2 charts + 1 table,
no memory leaks after 50 mount/unmount cycles (heap snapshot).

## Deliverables

### 1. WidgetContainer

Generic wrapper providing: title bar, loading spinner, error boundary,
consistent sizing. All widgets render inside this shell.

- `src/widgets/WidgetContainer.tsx`

### 2. useEChartsInstance hook

Manages ECharts instance lifecycle: init on mount, dispose on unmount,
resize on container change. Guarantees no leaked instances.

- `src/hooks/useEChartsInstance.ts`

### 3. KPI Card widget

Single metric display: big number + optional label + optional
comparison delta. Uses `useQueryResult` with a single metric spec.

- `src/widgets/KpiCard.tsx`

### 4. Chart widgets (Line, Bar, Pie)

Three ECharts-based chart types. Each takes a `QuerySpec` (groupBy +
metrics), renders via `useEChartsInstance`. Shared chart config
factory for common options (tooltip, legend, responsive).

- `src/widgets/LineChart.tsx`
- `src/widgets/BarChart.tsx`
- `src/widgets/PieChart.tsx`

### 5. Virtualized data table

TanStack Table + TanStack Virtual for scrolling through large result
sets. Column sorting, basic formatting. Paginated query via
`useQueryResult` with limit/offset.

- `src/widgets/DataTable.tsx`

### 6. Demo dashboard

Temporary composition in App.tsx that wires up all widgets to a
loaded dataset for testing. Will be replaced by dashboard layout in
Phase 5.

## Dependencies to install

- `echarts` — chart rendering (already in brief's tech stack)
- `@tanstack/react-table` — headless table logic
- `@tanstack/react-virtual` — row virtualization

## Files to create/modify

| File | Action |
|---|---|
| `src/widgets/WidgetContainer.tsx` | Create |
| `src/hooks/useEChartsInstance.ts` | Create |
| `src/widgets/KpiCard.tsx` | Create |
| `src/widgets/LineChart.tsx` | Create |
| `src/widgets/BarChart.tsx` | Create |
| `src/widgets/PieChart.tsx` | Create |
| `src/widgets/DataTable.tsx` | Create |
| `src/app/App.tsx` | Modify — demo dashboard layout |

## Implementation order

1. Install dependencies (echarts, tanstack)
2. WidgetContainer
3. useEChartsInstance hook
4. KPI Card
5. Bar Chart
6. Line Chart
7. Pie Chart
8. Data Table (TanStack)
9. Demo dashboard wiring in App.tsx
10. Memory leak verification

## Risks

- ECharts dispose leaks if unmount order is wrong — hook must handle
  strict mode double-mount
- TanStack Virtual row height estimation for variable content
- Chart resize observer cleanup
