import type { LayoutItem } from 'react-grid-layout';

export type GridBreakpoint = 'lg' | 'md' | 'sm' | 'xs';

/** Breakpoint → min-width mapping (in px). */
export const GRID_BREAKPOINTS: Record<GridBreakpoint, number> = {
  lg: 1200,
  md: 768,
  sm: 480,
  xs: 0,
};

/** Columns for the KPI zone (4 per row on lg). */
export const KPI_COLS: Record<GridBreakpoint, number> = {
  lg: 4,
  md: 2,
  sm: 1,
  xs: 1,
};

/** Columns for the chart zone (2 per row on lg). */
export const CHART_COLS: Record<GridBreakpoint, number> = {
  lg: 2,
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

/** KPI card footprint — fixed 1×2. */
const KPI_W = 1;
const KPI_H = 2;

/** Chart footprint — fixed 1×4 (one column per chart at lg, 4 rows tall). */
const CHART_W = 1;
const CHART_H = 4;

/**
 * Default layout for the KPI zone.
 * Widgets are fixed-size (resize disabled). Drag reorders only.
 */
export function buildDefaultKpiLayout(): readonly LayoutItem[] {
  return [
    {
      i: WIDGET_IDS.kpiUnique,
      x: 0,
      y: 0,
      w: KPI_W,
      h: KPI_H,
      minW: KPI_W,
      maxW: KPI_W,
      minH: KPI_H,
      maxH: KPI_H,
      isResizable: false,
    },
    {
      i: WIDGET_IDS.kpiCount,
      x: 1,
      y: 0,
      w: KPI_W,
      h: KPI_H,
      minW: KPI_W,
      maxW: KPI_W,
      minH: KPI_H,
      maxH: KPI_H,
      isResizable: false,
    },
  ];
}

/**
 * Default layout for the chart zone.
 * Widgets are fixed-size (resize disabled). Drag reorders only.
 */
export function buildDefaultChartLayout(): readonly LayoutItem[] {
  return [
    {
      i: WIDGET_IDS.barChart,
      x: 0,
      y: 0,
      w: CHART_W,
      h: CHART_H,
      minW: CHART_W,
      maxW: CHART_W,
      minH: CHART_H,
      maxH: CHART_H,
      isResizable: false,
    },
    {
      i: WIDGET_IDS.lineChart,
      x: 1,
      y: 0,
      w: CHART_W,
      h: CHART_H,
      minW: CHART_W,
      maxW: CHART_W,
      minH: CHART_H,
      maxH: CHART_H,
      isResizable: false,
    },
    {
      i: WIDGET_IDS.pieChart,
      x: 0,
      y: CHART_H,
      w: CHART_W,
      h: CHART_H,
      minW: CHART_W,
      maxW: CHART_W,
      minH: CHART_H,
      maxH: CHART_H,
      isResizable: false,
    },
  ];
}
