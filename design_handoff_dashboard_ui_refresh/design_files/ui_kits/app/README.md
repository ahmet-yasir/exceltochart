# exceltocharts UI Kit — App

High-fidelity recreation of the exceltocharts dashboard app.

## Screens covered

1. **Empty state** — no dataset loaded, upload prompt
2. **Dashboard (normal mode)** — sidebar open, filter bar, KPI widgets, charts, data table
3. **Dashboard (compare mode)** — period A vs B banner, compare KPI widgets
4. **Widget Builder modal** — add widget flow
5. **Sidebar (full)** — all sections expanded

## Files

| File | Description |
|---|---|
| `index.html` | Main entry — full interactive prototype |
| `Sidebar.jsx` | Collapsible sidebar + section |
| `WidgetContainer.jsx` | Generic widget wrapper (title bar, loading, error) |
| `KpiCard.jsx` | KPI metric card (normal + compare delta) |
| `FilterBar.jsx` | Pinned filter bar + filter chips |
| `Dashboard.jsx` | Dashboard grid with mock KPI + chart widgets |
| `Modals.jsx` | Query Builder modal + Privacy modal |

## Design notes

- Uses CSS variables matching `colors_and_type.css` — themes work out of the box
- All icons are inline SVG, matching the codebase exactly
- No external fonts or CDN resources
- Sidebar is 280px, slides in/out with `transform: translateX`
- Chart areas are placeholder divs (no real ECharts in the kit)
