import type { LayoutItem } from 'react-grid-layout';

/**
 * Breakpoint identifiers used across the layout system.
 */
export type GridBreakpoint = 'lg' | 'md' | 'sm' | 'xs';

/** Breakpoint → min-width mapping (in px). */
export const GRID_BREAKPOINTS: Record<GridBreakpoint, number> = {
  lg: 1200,
  md: 768,
  sm: 480,
  xs: 0,
};

/** Columns per breakpoint. */
export const GRID_COLS: Record<GridBreakpoint, number> = {
  lg: 4,
  md: 2,
  sm: 1,
  xs: 1,
};

/** Fixed widget IDs for the default dashboard. */
export const WIDGET_IDS = {
  kpiUnique: 'kpi-unique',
  kpiCount: 'kpi-count',
  barChart: 'bar-chart',
  lineChart: 'line-chart',
  pieChart: 'pie-chart',
  dataTable: 'data-table',
} as const;

/**
 * Generate a default layout for the desktop (lg) breakpoint.
 * RGL auto-generates layouts for smaller breakpoints via compaction.
 */
export function buildDefaultLayout(): readonly LayoutItem[] {
  return [
    // KPI cards — top row, 1 col each
    { i: WIDGET_IDS.kpiUnique, x: 0, y: 0, w: 1, h: 2, minW: 1, minH: 2 },
    { i: WIDGET_IDS.kpiCount, x: 1, y: 0, w: 1, h: 2, minW: 1, minH: 2 },

    // Charts — 2 cols each
    { i: WIDGET_IDS.barChart, x: 0, y: 2, w: 2, h: 3, minW: 1, minH: 2 },
    { i: WIDGET_IDS.lineChart, x: 2, y: 2, w: 2, h: 3, minW: 1, minH: 2 },
    { i: WIDGET_IDS.pieChart, x: 0, y: 5, w: 2, h: 3, minW: 1, minH: 2 },

    // Table — full width
    { i: WIDGET_IDS.dataTable, x: 0, y: 8, w: 4, h: 4, minW: 2, minH: 3 },
  ];
}
