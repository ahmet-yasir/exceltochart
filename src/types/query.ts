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
};

/** Result of the `distinctValues` worker RPC. */
export type DistinctValuesResult = {
  values: DistinctValueEntry[];
  /** True when more values exist beyond `limit` (for "… and N more" hints). */
  hasMore: boolean;
};
