import type { WidgetConfig } from '@/types/widget';
import type { QuerySpec, FilterExpression, Aggregation } from '@/types/query';
import type { ColumnMeta } from '@/types/dataset';

/** Fixed alias used for the single metric on every widget. */
export const WIDGET_METRIC_ALIAS = 'metric';

/** Default row limit for chart widgets when the user hasn't set one. */
export const DEFAULT_CHART_LIMIT = 10;

/**
 * Translate a user-editable `WidgetConfig` + the current global filter
 * list into a `QuerySpec` that the engine can execute.
 *
 * KPI widgets have no groupBy and no limit.
 * Chart widgets (bar / line / pie) group by their `groupBy` column
 * and are sorted by the metric descending so the top-N is deterministic.
 */
export function buildSpec(
  widget: WidgetConfig,
  filters: FilterExpression[],
): QuerySpec {
  const metric = {
    column: widget.metric.column,
    aggregation: widget.metric.aggregation,
    alias: WIDGET_METRIC_ALIAS,
  };

  if (widget.kind === 'kpi') {
    return {
      source: widget.datasetId,
      filters,
      groupBy: [],
      metrics: [metric],
    };
  }

  const groupBy = widget.groupBy ? [widget.groupBy] : [];
  return {
    source: widget.datasetId,
    filters,
    groupBy,
    metrics: [metric],
    sort: [{ column: WIDGET_METRIC_ALIAS, direction: 'desc' }],
    limit: widget.limit ?? DEFAULT_CHART_LIMIT,
  };
}

// ---------------------------------------------------------------------------
// Aggregation availability by column type
// ---------------------------------------------------------------------------

const NUMERIC_SQL_TYPES = [
  'DOUBLE',
  'BIGINT',
  'INTEGER',
  'FLOAT',
  'DECIMAL',
  'REAL',
  'SMALLINT',
  'TINYINT',
  'HUGEINT',
];

const NUMERIC_AGGS: readonly Aggregation[] = [
  'sum',
  'avg',
  'min',
  'max',
  'median',
  'count',
  'count_distinct',
] as const;

const NON_NUMERIC_AGGS: readonly Aggregation[] = [
  'count',
  'count_distinct',
] as const;

/** True when a DuckDB sqlType string corresponds to a numeric column. */
export function isNumericSqlType(sqlType: string): boolean {
  const u = sqlType.toUpperCase();
  return NUMERIC_SQL_TYPES.some((t) => u.includes(t));
}

/**
 * Return the set of aggregations valid for a column of the given type.
 * Numeric columns get all aggregations; non-numeric are restricted to
 * `count` / `count_distinct` (sum/avg on a VARCHAR is a SQL error).
 */
export function aggregationsForColumn(
  column: ColumnMeta | undefined,
): readonly Aggregation[] {
  if (!column) return NON_NUMERIC_AGGS;
  return isNumericSqlType(column.sqlType) ? NUMERIC_AGGS : NON_NUMERIC_AGGS;
}

/** Human-readable label for an aggregation (en). */
export const AGGREGATION_LABELS: Record<Aggregation, string> = {
  sum: 'Sum',
  avg: 'Average',
  min: 'Min',
  max: 'Max',
  median: 'Median',
  count: 'Count',
  count_distinct: 'Unique count',
};
