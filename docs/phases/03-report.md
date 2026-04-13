# Phase 3 — Core Widgets · Report

**Status:** Complete
**Branch:** `phase/03-widget-framework`
**Commits:** `eb4d8e5` through `3976a29`

## Deliverables

| Widget | File | Notes |
|---|---|---|
| WidgetContainer | `src/widgets/WidgetContainer.tsx` | Generic wrapper: title bar, loading spinner, error boundary |
| KPI Card | `src/widgets/KpiCard.tsx` | Single-metric big-number display |
| Bar Chart | `src/widgets/BarChart.tsx` | Vertical bar via ECharts |
| Line Chart | `src/widgets/LineChart.tsx` | Line chart via ECharts |
| Pie Chart | `src/widgets/PieChart.tsx` | Donut/pie via ECharts |
| Data Table | `src/widgets/DataTable.tsx` | Virtualized with TanStack Table + Virtual |

## Infrastructure

- `src/hooks/useEChartsInstance.ts` — ECharts lifecycle hook with strict-mode-safe init/dispose/resize. ResizeObserver cleanup included.
- Demo dashboard wired in `src/app/App.tsx` — auto-detects columns from dataset metadata.

## Quality gates

- `tsc --noEmit` — 0 errors
- `npm run build` — passes
- `vitest run` — 6/6 passed
- `eslint` — 0 errors

## Late fix

- `3976a29` — Singleton promise for DuckDB init (prevents double-init race), chunked XLSX parsing for large files, TRY_CAST in view creation for type safety.

## Known limitations

- Memory leak verification (50 mount/unmount cycles) requires manual heap snapshot testing — dispose discipline is implemented but not CI-verifiable.
