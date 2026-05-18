import type { Aggregation, DateBucket } from './query';

/** Built-in chart color palettes selectable per widget. */
export type ColorPalette =
  | 'default'
  | 'vibrant'
  | 'pastel'
  | 'cool'
  | 'warm'
  | 'mono';

/**
 * Widget kinds supported by the Query Builder.
 * `kpi` renders a single-number card; `bar` / `line` / `pie` render an
 * ECharts instance grouped by one column. `bar` and `line` optionally
 * accept extra metrics to render as multi-series.
 */
export type WidgetKind = 'kpi' | 'bar' | 'line' | 'pie' | 'compare-table';

/** Chart-specific display options persisted on the widget. */
export type ChartOptions = {
  /** Show X-axis tick labels. Default true. */
  showXAxisLabels?: boolean;
  /** Show Y-axis tick labels. Default true. */
  showYAxisLabels?: boolean;
  /** Show legend. Default true. */
  showLegend?: boolean;
  /** X-axis label rotation in degrees. Default auto. */
  xAxisRotation?: number;
  /** Smooth lines (line charts). Default true. */
  smooth?: boolean;
  /** Optional X-axis title rendered under the tick labels. */
  xAxisTitle?: string;
  /** Optional Y-axis title rendered next to the tick labels. */
  yAxisTitle?: string;
  /** Font size in px for axis titles only. Default 11. */
  axisTitleFontSize?: number;
  /** Color palette applied to series. Default 'default'. */
  colorPalette?: ColorPalette;

  // Pie-specific
  /** Pie label format: 'percent' | 'value' | 'both' | 'name' | 'name-value' | 'name-percent' | 'percent-value'. Default 'both'. */
  pieLabelFormat?: 'percent' | 'value' | 'both' | 'name' | 'name-value' | 'name-percent' | 'percent-value';
  /** Pie label position: 'outside' | 'inside'. Default 'outside'. */
  pieLabelPosition?: 'outside' | 'inside';
  /** Show as donut (inner radius). Default true. */
  donut?: boolean;
  /**
   * Render a small "Toplam: N" overlay in the pie chart's top-left
   * corner showing the sum of all segment values. Default false.
   */
  pieShowTotal?: boolean;

  // Bar-specific
  /** Show bar values on top. Default false. */
  showBarLabels?: boolean;
};

/**
 * User-editable widget configuration, persisted per dataset.
 *
 * Filters are *not* part of the config — they come from the global
 * filter state at render time. This keeps the config portable and
 * avoids stale filter snapshots in storage.
 */
export type WidgetConfig = {
  /** Stable id, also used as the react-grid-layout item key. */
  id: string;
  datasetId: string;
  /**
   * Dashboard mode the widget belongs to (D-020). Pre-v7 widgets are
   * migrated to `'normal'` on first load; new widgets inherit the
   * current mode from `useModeStore` at creation time.
   */
  mode: 'normal' | 'compare';
  kind: WidgetKind;
  title: string;
  /** Grouping column (charts only — ignored for `kpi`). */
  groupBy?: string;
  /** Single metric with its aggregation. */
  metric: {
    column: string;
    aggregation: Aggregation;
    /** User-editable display label (falls back to `${agg} ${column}`). */
    label?: string;
  };
  /** Additional metrics for multi-series bar/line charts. */
  extraMetrics?: Array<{
    column: string;
    aggregation: Aggregation;
    label?: string;
  }>;
  /**
   * "Seri kırılımı" — when set, the chart renders one series per
   * distinct value of `breakdownBy` (bar / line only). Mutually
   * exclusive with `extraMetrics`: the breakdown adds the second
   * grouping dimension that extraMetrics would otherwise reserve for a
   * different metric column. Allows explicit `undefined` so the
   * settings modal can clear the field via a partial-update patch.
   */
  breakdownBy?: string | undefined;
  /**
   * Maximum number of breakdown series rendered, picked as the top-N by
   * total metric value across the X-axis. Defaults to 8 to keep the
   * chart legible. Ignored when `breakdownBy` is unset.
   */
  breakdownLimit?: number | undefined;
  /** Row limit (charts only — defaults to 10 in the spec builder). */
  limit?: number;
  /** Chart display customization. */
  chartOptions?: ChartOptions | undefined;
  /** User note displayed below the chart. */
  note?: string | undefined;
  /**
   * Date bucket granularity for the groupBy column when it is a DATE /
   * TIMESTAMP. Default `'month'`. Ignored for non-date groupBy columns.
   */
  dateBucket?: DateBucket;
};
