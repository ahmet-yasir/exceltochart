/**
 * Query specification types — the contract between UI and data engine.
 *
 * Components build a QuerySpec describing what data they need.
 * The worker translates it to SQL, executes, caches, and returns
 * a QueryResult. Identical specs (by hash) return cached results.
 */

export type Aggregation =
  | 'sum'
  | 'avg'
  | 'min'
  | 'max'
  | 'count'
  | 'count_distinct'
  | 'median';

export type MetricSpec = {
  column: string;
  aggregation: Aggregation;
  alias: string;
};

export type SortSpec = {
  column: string;
  direction: 'asc' | 'desc';
};

export type FilterOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'in'
  | 'not_in'
  | 'contains'
  | 'not_contains'
  | 'between'
  | 'is_null'
  | 'is_not_null';

export type FilterSource = 'manual' | 'drilldown';

export type FilterExpression = {
  column: string;
  operator: FilterOperator;
  /** Value(s) for the filter. Arrays for 'in'/'not_in'/'between'. */
  value: string | number | boolean | null | Array<string | number>;
  /** Where the filter originated. Defaults to 'manual'. */
  source?: FilterSource;
};

/** Truncation granularity for DATE/TIMESTAMP group-by columns. */
export type DateBucket = 'day' | 'month' | 'year';

/**
 * Per-column value transform applied query-time. Two kinds:
 *  - `map`: categorical synonym mapping (`{ "ist": "Istanbul", ... }`).
 *    `fallback` decides what happens to unmapped values: `'as_is'`
 *    keeps them, `'other'` rewrites them to the `otherLabel` string.
 *  - `bin`: numeric bucketing into named ranges. Each bin has an
 *    optional `min` (inclusive) and `max` (exclusive); omit either
 *    end for open-ended bins.
 * Applied to the GROUP BY column and to any filter condition on that
 * column, so downstream labels and filters stay consistent.
 */
export type ColumnTransform =
  | {
      kind: 'map';
      column: string;
      /** source value → canonical label. Keys are compared literally. */
      mapping: Record<string, string>;
      fallback: 'as_is' | 'other';
      /** Label used when `fallback` is `'other'`. Defaults to 'Diğer'. */
      otherLabel?: string;
    }
  | {
      kind: 'bin';
      column: string;
      bins: Array<{ min?: number; max?: number; label: string }>;
      /** Label for values outside every bin. Defaults to 'Diğer'. */
      otherLabel?: string;
    };

export type QuerySpec = {
  source: string;
  filters: FilterExpression[];
  groupBy: string[];
  metrics: MetricSpec[];
  sort?: SortSpec[];
  limit?: number;
  /**
   * Optional date-bucket per groupBy column. When set, the worker emits
   * `DATE_TRUNC(<bucket>, col) AS col` for that column so daily rows are
   * collapsed into months/years before aggregation. Alias stays unchanged.
   */
  groupByBuckets?: Record<string, DateBucket>;
  /**
   * Optional value transforms per column. When set, the worker wraps the
   * groupBy and filter references to that column in a CASE expression so
   * categorical synonyms collapse and numeric ranges become buckets
   * before aggregation. Output columns keep the original name via alias.
   */
  transforms?: Record<string, ColumnTransform>;
};

/** Row shape returned by a query — always string-keyed. */
export type QueryResultRow = Record<string, unknown>;

export type QueryResult = {
  specHash: string;
  rows: QueryResultRow[];
  rowCount: number;
  durationMs: number;
};

/** Single distinct-value entry with its observed frequency. */
export type DistinctValueEntry = {
  value: string;
  count: number;
};

/** Arguments for the `distinctValues` worker RPC. */
export type DistinctValuesRequest = {
  source: string;
  column: string;
  /** Substring match (ILIKE) applied to the value; empty = no filter. */
  search?: string;
  /** Maximum number of values to return. Defaults to 200 in the worker. */
  limit?: number;
  /**
   * Optional value transform applied inside the distinct projection, so
   * the list shows the mapped labels the user will see in charts rather
   * than the raw cell values.
   */
  transform?: ColumnTransform;
};

/** Result of the `distinctValues` worker RPC. */
export type DistinctValuesResult = {
  values: DistinctValueEntry[];
  /** True when more values exist beyond `limit` (for "… and N more" hints). */
  hasMore: boolean;
};

/**
 * Arguments for the export RPCs (`getExportRowCount`, `exportFilteredRows`).
 * Filters and transforms mirror the `QuerySpec` shape so the export view
 * matches what the user is currently looking at.
 */
export type ExportRequest = {
  datasetId: string;
  filters: FilterExpression[];
  /** Per-column value transforms (synonym maps + numeric bins). */
  transforms?: Record<string, ColumnTransform>;
};

/** Cheap row-count probe used to gate large exports before building. */
export type ExportRowCountResult = {
  rowCount: number;
};

/**
 * Result of `exportFilteredRows`: row count + an XLSX workbook serialized
 * as an `ArrayBuffer`. Caller wraps it in a Blob and triggers a download.
 */
export type ExportFilteredRowsResult = {
  rowCount: number;
  buffer: ArrayBuffer;
};
