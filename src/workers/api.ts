/**
 * Public Comlink RPC surface for the query worker (R-2).
 *
 * This module owns the {@link QueryWorkerApi} contract and the `api`
 * value that `query.worker.ts` hands to `Comlink.expose`. All actual
 * work delegates to `duckdb-handles`, `cache`, and `file-ingest`;
 * keeping the dispatch table thin here lets the worker entry remain a
 * one-liner bootstrap.
 */
import * as Comlink from 'comlink';
import type {
  ColumnMeta,
  ColumnOverrides,
  DatasetPreview,
} from '@/types/dataset';
import type {
  QuerySpec,
  QueryResult,
  QueryResultRow,
  DistinctValuesRequest,
  DistinctValuesResult,
  ExportRequest,
  ExportRowCountResult,
  ExportFilteredRowsResult,
} from '@/types/query';
import type { CompareConfigEntry } from '@/persistence/config-db';
import { hashSpec } from '@/engine/spec-hash';
import { runProfileWithConnection, type ColumnProfile } from '@/engine/profiler';
import { buildDistinctValuesSql } from '@/engine/distinct-values';
import { escId } from '@/engine/sql-utils';
import { buildExportSql, buildExportCountSql } from '@/engine/export-sql';
import { buildSql } from '@/engine/build-sql';
import { buildCompareSql } from '@/engine/build-compare-sql';
import {
  buildExportWorkbook,
  type WidgetExportData,
} from '@/engine/build-export-workbook';
import { ensureDuckDb, type DuckDbHandles } from './duckdb-handles';
import {
  getMetricsSnapshot,
  lruGet,
  lruInvalidate,
  lruInvalidateCompare,
  lruSet,
  profileGet,
  profileInvalidate,
  profileSet,
  recordDuration,
  type WorkerMetrics,
} from './cache';
import {
  buildPreview,
  carryPercentMetadata,
  createTypedView,
  getRawTable,
  insertCsvAsTable,
  insertXlsxChunked,
  makeTableName,
  prepareXlsx,
  recordPercentColumns,
  trackViewMapping,
} from './file-ingest';
import { toJsRow } from './arrow-utils';

export type { WorkerMetrics };

/** Public Comlink API exposed to the main thread. */
export type QueryWorkerApi = {
  ping(): Promise<string>;
  loadFile(file: File): Promise<DatasetPreview>;
  getPreview(datasetId: string, limit?: number): Promise<DatasetPreview>;
  executeQuery(spec: QuerySpec): Promise<QueryResult>;
  invalidateCache(source: string): Promise<void>;
  /**
   * Drop only the compare-mode cache entries for a dataset, leaving
   * the normal-mode cache warm. Used by the compare-config store when
   * the user clears the active comparison so the next normal-mode
   * render still hits the cache (R-20).
   */
  invalidateCompareCache(source: string): Promise<void>;
  profileDataset(datasetId: string): Promise<ColumnProfile[]>;
  invalidateProfile(datasetId: string): Promise<void>;
  distinctValues(req: DistinctValuesRequest): Promise<DistinctValuesResult>;
  /**
   * Rebuild the typed view for `datasetId` using the supplied overrides.
   * Pass an empty object to clear all overrides and fall back to auto-detect.
   * Invalidates the query and profile caches for this dataset and returns
   * a fresh preview with updated column types.
   */
  applyColumnOverrides(
    datasetId: string,
    overrides: ColumnOverrides,
  ): Promise<DatasetPreview>;
  /**
   * Cheap row-count probe used to gate large exports. Same WHERE shape
   * as `exportFilteredRows`, no projection / no XLSX serialization.
   */
  getExportRowCount(req: ExportRequest): Promise<ExportRowCountResult>;
  /**
   * Materialize the filtered rows of a dataset and serialize them as
   * an XLSX workbook. Throws when row count exceeds the hard cap
   * (1 000 000, matching Excel's own .xlsx limit). Caller is expected
   * to call `getExportRowCount` first for warn-threshold UX (D-023).
   */
  exportFilteredRows(req: ExportRequest): Promise<ExportFilteredRowsResult>;
  /**
   * Dev-panel metrics: cache hits, misses, recent query durations.
   * Cheap to call — reads from the in-worker counters.
   */
  getMetrics(): Promise<WorkerMetrics>;
  /**
   * Min / max year of `dateColumn` in `datasetId`. Used by the
   * compare-mode config UI to populate year dropdowns (D-020).
   * Returns `null` when the column has no non-null values.
   */
  getDateColumnYearRange(
    datasetId: string,
    dateColumn: string,
  ): Promise<{ min: number; max: number } | null>;
  /**
   * Compare-mode counterpart of {@link executeQuery}. Same spec, but
   * the underlying SQL filters to the union of `config.periodA` and
   * `config.periodB` and tags every row with `__period__: 'A' | 'B'`
   * (D-020). The returned {@link QueryResult} carries `compareMeta`
   * with the localized labels the widget should render.
   */
  executeCompareQuery(
    spec: QuerySpec,
    config: CompareConfigEntry,
    labels: { labelA: string; labelB: string },
  ): Promise<QueryResult>;
};

/** Hard row cap for Excel export — matches Excel's own .xlsx limit. */
const MAX_EXPORT_ROWS = 1_000_000;

async function executeQueryInner(
  h: DuckDbHandles,
  spec: QuerySpec,
): Promise<QueryResult> {
  const key = spec.source + ':' + hashSpec(spec);

  const cached = lruGet(key);
  if (cached) return cached;

  const sql = buildSql(spec);
  const t0 = performance.now();
  const result = await h.conn.query(sql);
  const durationMs = Math.round(performance.now() - t0);
  recordDuration(durationMs);

  const rows: QueryResultRow[] = result.toArray().map((row) => toJsRow(row));

  const qr: QueryResult = {
    specHash: hashSpec(spec),
    rows,
    rowCount: rows.length,
    durationMs,
  };

  lruSet(key, qr);
  return qr;
}

export const api: QueryWorkerApi = {
  async ping() {
    return 'pong';
  },

  async loadFile(file) {
    const h = await ensureDuckDb();
    const tableName = makeTableName(file.name);
    const lower = file.name.toLowerCase();

    const buffer = await file.arrayBuffer();

    if (lower.endsWith('.csv')) {
      await insertCsvAsTable(h, buffer, tableName);
    } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      const ctx = prepareXlsx(buffer);
      await insertXlsxChunked(h, ctx, tableName);
      recordPercentColumns(tableName, ctx);
    } else {
      throw new Error(`Unsupported file type: ${file.name}`);
    }

    // Create a typed view on top of the raw all_varchar table.
    // Numeric columns get TRY_CAST(→ DOUBLE), strings stay VARCHAR.
    // All queries and previews use the view, not the raw table.
    const viewName = await createTypedView(h, tableName);
    trackViewMapping(viewName, tableName);
    carryPercentMetadata(tableName, viewName);

    return buildPreview(h, viewName, 1000);
  },

  async getPreview(datasetId, limit = 1000) {
    const h = await ensureDuckDb();
    return buildPreview(h, datasetId, limit);
  },

  async executeQuery(spec) {
    const h = await ensureDuckDb();
    return executeQueryInner(h, spec);
  },

  async invalidateCache(source) {
    lruInvalidate(source);
  },

  async invalidateCompareCache(source) {
    lruInvalidateCompare(source);
  },

  async profileDataset(datasetId) {
    const cached = profileGet(datasetId);
    if (cached) return cached;

    const h = await ensureDuckDb();
    const schemaResult = await h.conn.query(`DESCRIBE ${escId(datasetId)}`);
    const columns: ColumnMeta[] = schemaResult.toArray().map((row) => {
      const json = row.toJSON() as Record<string, unknown>;
      return {
        name: String(json.column_name ?? ''),
        sqlType: String(json.column_type ?? ''),
      };
    });
    const profile = await runProfileWithConnection(h.conn, datasetId, columns);
    profileSet(datasetId, profile);
    return profile;
  },

  async invalidateProfile(datasetId) {
    profileInvalidate(datasetId);
  },

  async applyColumnOverrides(datasetId, overrides) {
    const h = await ensureDuckDb();
    const rawTable = getRawTable(datasetId);
    if (!rawTable) {
      throw new Error(`Unknown dataset: ${datasetId}`);
    }
    // createTypedView drops the existing view and rebuilds it under
    // the same name (<rawTable>_v), so the datasetId stays stable.
    await createTypedView(h, rawTable, overrides);
    lruInvalidate(datasetId);
    profileInvalidate(datasetId);
    return buildPreview(h, datasetId, 1000);
  },

  async distinctValues({ source, column, search, limit, transform }) {
    const h = await ensureDuckDb();
    const effectiveLimit = Math.max(1, Math.floor(limit ?? 200));
    const sql = buildDistinctValuesSql({
      source,
      column,
      ...(search ? { search } : {}),
      ...(transform ? { transform } : {}),
      limit: effectiveLimit,
    });
    const r = await h.conn.query(sql);
    const rows = r.toArray().map((row) => row.toJSON() as Record<string, unknown>);
    const hasMore = rows.length > effectiveLimit;
    const values = rows.slice(0, effectiveLimit).map((row) => ({
      value: String(row.v ?? ''),
      count: typeof row.c === 'bigint' ? Number(row.c) : Number(row.c ?? 0),
    }));
    return { values, hasMore };
  },

  async getExportRowCount({ datasetId, filters, transforms }) {
    const h = await ensureDuckDb();
    const sql = buildExportCountSql({
      source: datasetId,
      filters,
      ...(transforms ? { transforms } : {}),
    });
    const r = await h.conn.query(sql);
    const row = r.toArray()[0];
    const json = row ? (row.toJSON() as Record<string, unknown>) : undefined;
    const raw = json?.n;
    const rowCount =
      typeof raw === 'bigint'
        ? Number(raw)
        : typeof raw === 'number'
          ? raw
          : Number(raw ?? 0);
    return { rowCount };
  },

  async exportFilteredRows(req) {
    const { datasetId, filters, transforms } = req;
    const h = await ensureDuckDb();

    // Hard cap check — match Excel's own .xlsx row limit (D-023).
    const countSql = buildExportCountSql({
      source: datasetId,
      filters,
      ...(transforms ? { transforms } : {}),
    });
    const cr = await h.conn.query(countSql);
    const cRow = cr.toArray()[0];
    const cJson = cRow ? (cRow.toJSON() as Record<string, unknown>) : undefined;
    const rawCount = cJson?.n;
    const rowCount =
      typeof rawCount === 'bigint'
        ? Number(rawCount)
        : typeof rawCount === 'number'
          ? rawCount
          : Number(rawCount ?? 0);
    if (rowCount > MAX_EXPORT_ROWS) {
      throw new Error(
        `Çok fazla satır (${rowCount.toLocaleString()}). Excel sınırı: ${MAX_EXPORT_ROWS.toLocaleString()}.`,
      );
    }

    // Read the dataset's full column list so we can validate the
    // visible subset and fall back to the full schema when none was
    // passed.
    const schema = await h.conn.query(`DESCRIBE ${escId(datasetId)}`);
    const allColumns: string[] = [];
    const columnTypes: Record<string, string> = {};
    for (const row of schema.toArray()) {
      const json = row.toJSON() as Record<string, unknown>;
      const name = String(json.column_name ?? '');
      allColumns.push(name);
      columnTypes[name] = String(json.column_type ?? '');
    }

    const requestedVisible = req.visibleColumns;
    const visibleColumns =
      requestedVisible && requestedVisible.length > 0
        ? requestedVisible.filter((c) => allColumns.includes(c))
        : allColumns;

    // Sheet 1 — filtered table data, projected to visible columns only.
    const sheet1Sql = buildExportSql({
      source: datasetId,
      columns: visibleColumns,
      filters,
      ...(transforms ? { transforms } : {}),
    });
    const result = await h.conn.query(sheet1Sql);

    const tableRows: unknown[][] = [];
    for (const arrowRow of result.toArray()) {
      const json = arrowRow.toJSON() as Record<string, unknown>;
      const cells: unknown[] = [];
      for (const col of visibleColumns) {
        let v = json[col];
        if (typeof v === 'bigint') v = Number(v);
        cells.push(v ?? null);
      }
      tableRows.push(cells);
    }

    // Sheet 2 — per-widget aggregated data. Reuses the worker's cached
    // query path so a chart that's already on screen is a free hit.
    // When the widget carries a `compare` block (D-020), route through
    // buildCompareSql so the exported sheet matches the on-screen
    // two-period rendering.
    const widgetData: WidgetExportData[] = [];
    for (const w of req.widgets ?? []) {
      if (w.compare) {
        const sql = buildCompareSql({
          spec: w.spec,
          config: {
            datasetId: w.spec.source,
            dateColumn: w.compare.config.dateColumn,
            granularity: w.compare.config.granularity,
            periodA: w.compare.config.periodA,
            periodB: w.compare.config.periodB,
            updatedAt: 0,
          },
        });
        const compareResult = await h.conn.query(sql);
        const rows = compareResult.toArray().map((row) => toJsRow(row));
        widgetData.push({ widget: w, rows });
      } else {
        const qr = await executeQueryInner(h, w.spec);
        widgetData.push({ widget: w, rows: qr.rows });
      }
    }

    const buffer = await buildExportWorkbook({
      table: { columns: visibleColumns, rows: tableRows, columnTypes },
      widgetData,
      chartImages: req.chartImages ?? {},
      ...(req.i18n ? { i18n: req.i18n } : {}),
    });

    return Comlink.transfer({ rowCount, buffer }, [buffer]);
  },

  async getMetrics() {
    return getMetricsSnapshot();
  },

  async getDateColumnYearRange(datasetId, dateColumn) {
    const h = await ensureDuckDb();
    const sql = `SELECT MIN(EXTRACT(YEAR FROM ${escId(dateColumn)})) AS min_y, MAX(EXTRACT(YEAR FROM ${escId(dateColumn)})) AS max_y FROM ${escId(datasetId)} WHERE ${escId(dateColumn)} IS NOT NULL`;
    const result = await h.conn.query(sql);
    const row = result.toArray()[0]?.toJSON() as
      | { min_y: unknown; max_y: unknown }
      | undefined;
    if (!row) return null;
    const min = typeof row.min_y === 'bigint' ? Number(row.min_y) : Number(row.min_y);
    const max = typeof row.max_y === 'bigint' ? Number(row.max_y) : Number(row.max_y);
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
    return { min, max };
  },

  async executeCompareQuery(spec, config, labels) {
    const h = await ensureDuckDb();
    // Cache key prefix `compare:` keeps these results separate from
    // the normal-mode cache so the same spec can coexist in both
    // modes without collision (D-020).
    const cacheKey = `compare:${spec.source}:${hashSpec(spec)}:${config.periodA.year}-${config.periodA.sub ?? 0}:${config.periodB.year}-${config.periodB.sub ?? 0}:${config.granularity}:${config.dateColumn}`;
    const cached = lruGet(cacheKey);
    if (cached) return cached;

    const sql = buildCompareSql({ spec, config });
    const t0 = performance.now();
    const result = await h.conn.query(sql);
    const durationMs = Math.round(performance.now() - t0);
    recordDuration(durationMs);

    const rows: QueryResultRow[] = result.toArray().map((row) => toJsRow(row));

    const qr: QueryResult = {
      specHash: hashSpec(spec),
      rows,
      rowCount: rows.length,
      durationMs,
      compareMeta: {
        labelA: labels.labelA,
        labelB: labels.labelB,
        dateColumn: config.dateColumn,
      },
    };
    lruSet(cacheKey, qr);
    return qr;
  },
};
