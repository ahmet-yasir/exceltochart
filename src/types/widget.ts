import type { Aggregation } from './query';

/**
 * Widget kinds supported by the Query Builder.
 * `kpi` renders a single-number card; `bar` / `line` / `pie` render
 * an ECharts instance grouped by one column.
 */
export type WidgetKind = 'kpi' | 'bar' | 'line' | 'pie';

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
  kind: WidgetKind;
  title: string;
  /** Grouping column (charts only — ignored for `kpi`). */
  groupBy?: string;
  /** Single metric with its aggregation. */
  metric: {
    column: string;
    aggregation: Aggregation;
  };
  /** Row limit (charts only — defaults to 10 in the spec builder). */
  limit?: number;
};
