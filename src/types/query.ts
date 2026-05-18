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
  /**
   * Compare-mode metadata. Present iff the worker ran a compare-mode
   * query (D-020). Each row in `rows` carries a `__period__` field
   * with value `'A'` or `'B'`; the labels here are user-facing
   * (e.g. "Mart 2025") so widgets can render legends without
   * re-deriving them.
   */
  compareMeta?: {
    labelA: string;
    labelB: string;
    /** Date column the comparison is anchored to. */
    dateColumn: string;
  };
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
 *
 * `getExportRowCount` only uses `datasetId` + `filters` + `transforms`; the
 * extra fields (`visibleColumns`, `widgets`, `chartImages`) are consumed by
 * `exportFilteredRows` to drive the multi-sheet workbook layout.
 */
export type ExportRequest = {
  datasetId: string;
  filters: FilterExpression[];
  /** Per-column value transforms (synonym maps + numeric bins). */
  transforms?: Record<string, ColumnTransform>;
  /**
   * Names of the columns to project on sheet 1, in display order. Hidden
   * columns are simply omitted. When undefined, the worker falls back to
   * the dataset's full column list.
   */
  visibleColumns?: string[];
  /** Chart widgets to render on sheets 2 + 3 (KPIs are skipped). */
  widgets?: WidgetExportSpec[];
  /**
   * Chart PNG snapshots keyed by widget id. Sheet 3 embeds whichever
   * widgets have an entry — taken on the main thread because ECharts
   * lives in the DOM.
   */
  chartImages?: Record<string, ChartImage>;
  /** Translated strings for the generated Excel workbook */
  i18n?: {
    sheetData: string;
    sheetChartData: string;
    sheetCharts: string;
    noChartWidgets: string;
    periodCol: string;
    noChartImages: string;
    /**
     * Subtitle row template under each breakdown-enabled widget on
     * sheet 2 (e.g. "Kırılım: __COL__"). The workbook builder
     * substitutes `__COL__` with the widget's breakdown column.
     */
    breakdownLabel: string;
    /** "Top {n} kazanan" — populated with the widget's limit. */
    compareTableWinnersHeader: string;
    /** "Top {n} kaybeden". */
    compareTableLosersHeader: string;
    /** "Kategori" column header for compare-table blocks. */
    compareTableCategoryCol: string;
    /** "Fark" column header for compare-table blocks. */
    compareTableDiffCol: string;
    /** "% Değişim" column header for compare-table blocks. */
    compareTablePercentCol: string;
  };
};

/**
 * Description of a single chart widget for the export pipeline. The worker
 * runs `spec` to produce sheet 2 rows and uses `seriesNames` / `groupBy*`
 * to build a readable header above each block.
 */
export type WidgetExportSpec = {
  id: string;
  title: string;
  kind: 'bar' | 'line' | 'pie' | 'compare-table';
  spec: QuerySpec;
  /** alias → display label, e.g. `{ metric: 'Sum revenue' }`. */
  seriesNames: Record<string, string>;
  /** Name of the group-by column (always set for chart widgets). */
  groupByColumn: string;
  /** SQL type of the group-by column, used for date formatting. */
  groupByColumnSqlType?: string;
  /**
   * Top-N row count, used only when `kind === 'compare-table'` to size the
   * winners / losers blocks emitted on sheet 2 + PDF compare-table pages.
   */
  compareTableLimit?: number;
  /**
   * "Seri kırılımı" — when set, sheet 2 pivots the (primary × breakdown)
   * rows so each distinct breakdown value becomes its own column. This
   * mirrors the on-screen bar / line chart layout, so the exported block
   * can be re-charted in Excel with one click. Mutually exclusive with
   * `extraMetrics` (the spec builder enforces the same exclusivity).
   */
  breakdownBy?: string;
  /** Top-N series cap when `breakdownBy` is set. Defaults to 8. */
  breakdownLimit?: number;
  /**
   * Primary-axis row cap forwarded from `widget.limit`. `0` / undefined
   * means "no cap" — matches the chart's own pivot. Applied client-side
   * because the breakdown SQL uses a safety cap instead of the user's
   * row limit.
   */
  breakdownPrimaryLimit?: number;
  /**
   * When set, the export pipeline runs the spec through
   * {@link buildCompareSql} instead of the normal builder so the
   * exported sheet matches what the user sees in compare mode (D-020).
   * `labels` are the localized period strings — they replace the raw
   * 'A' / 'B' tags in the rendered "Dönem" column.
   */
  compare?: {
    config: {
      dateColumn: string;
      granularity: 'monthly' | 'quarterly' | 'semiannual' | 'yearly';
      periodA: { year: number; sub?: number };
      periodB: { year: number; sub?: number };
    };
    labelA: string;
    labelB: string;
  };
};

/** A snapshotted ECharts widget, packaged for sheet-3 image embed. */
export type ChartImage = {
  /** PNG data URL like `data:image/png;base64,…`. */
  dataUrl: string;
  width: number;
  height: number;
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
