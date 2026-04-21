/**
 * Shared dataset types used across the app, worker, and store.
 *
 * These types describe the *aggregated preview* of a dataset — React
 * components only ever see this shape, never raw row arrays.
 */

/** A single column's metadata. */
export type ColumnMeta = {
  name: string;
  /** DuckDB-reported SQL type (e.g. `VARCHAR`, `BIGINT`, `DOUBLE`, `DATE`). */
  sqlType: string;
  /** Optional display hint detected from the source file (e.g. `'percent'`). */
  displayFormat?: 'percent';
};

/**
 * Preview result returned by the worker after a dataset is loaded.
 * `rows` is bounded (≤ 100 in Phase 1) — NEVER the full dataset.
 */
export type DatasetPreview = {
  /** Stable dataset id (also the DuckDB table name). */
  datasetId: string;
  /** Total row count — computed by DuckDB, not the preview slice length. */
  rowCount: number;
  /** Column metadata in display order. */
  columns: ColumnMeta[];
  /** Preview rows — keys match column names. */
  rows: Array<Record<string, unknown>>;
};

/** Lifecycle status for a single dataset. */
export type DatasetStatus =
  | { kind: 'idle' }
  | { kind: 'loading'; fileName: string }
  | { kind: 'ready'; preview: DatasetPreview }
  | { kind: 'error'; message: string };

/** Target type for a user-supplied column override. */
export type ColumnOverrideType = 'text' | 'numeric' | 'date';

/**
 * Supported date parse formats. Keys mirror the worker's
 * DATE_FORMATS suffixes (`date_<key>`).
 */
export type ColumnDateFormat = 'iso' | 'tr_dot' | 'tr_slash' | 'tr_dash';

/**
 * Manual override of a single column's inferred type.
 * Applied at typed-view build time (`CASE` / `TRY_CAST`).
 * Values that fail the target cast become NULL.
 */
export type ColumnOverride =
  | { type: 'text' }
  | { type: 'numeric'; trNumeric?: boolean }
  | { type: 'date'; dateFormat: ColumnDateFormat };

/** Per-dataset override map: column name → override. */
export type ColumnOverrides = Record<string, ColumnOverride>;
