/// <reference lib="webworker" />
/**
 * Query worker — the single Comlink-exposed endpoint for all
 * data-engine operations in Phase 1.
 *
 * Responsibilities:
 *  - Own the DuckDB-WASM instance (loaded from bundled assets, no CDN).
 *  - Parse uploaded CSV/XLSX files off the main thread.
 *  - Insert parsed rows into DuckDB and return bounded previews.
 *
 * React NEVER sees raw rows — only `DatasetPreview` aggregates (≤ 100 rows).
 */
import * as Comlink from 'comlink';
import * as duckdb from '@duckdb/duckdb-wasm';
import * as XLSX from 'xlsx';

// Bundled DuckDB assets — resolved to URLs at build time, never fetched
// from a CDN. Vite copies these into the final bundle.
import duckdbWasmEh from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import duckdbWorkerEh from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';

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
import { buildOverrideExpr } from '@/engine/column-overrides';
import { escId } from '@/engine/sql-utils';
import { buildExportSql, buildExportCountSql } from '@/engine/export-sql';
import { buildSql } from '@/engine/build-sql';
import { buildCompareSql } from '@/engine/build-compare-sql';
import {
  buildExportWorkbook,
  type WidgetExportData,
} from '@/engine/build-export-workbook';

type DuckDbHandles = {
  db: duckdb.AsyncDuckDB;
  conn: duckdb.AsyncDuckDBConnection;
};

let initPromise: Promise<DuckDbHandles> | null = null;
let datasetCounter = 0;
/** Per-table metadata: which columns (by name) are percentage-formatted. */
const percentColumnsMap = new Map<string, Set<string>>();
/** Per-view raw table name (datasetId == view name → raw all_varchar table). */
const rawTableMap = new Map<string, string>();

/**
 * Lazily boot DuckDB-WASM. Uses a singleton promise so that
 * concurrent callers (e.g. 5 widgets mounting at once) all wait
 * on the same init — no duplicate engines.
 */
function ensureDuckDb(): Promise<DuckDbHandles> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const bundleWorker = new Worker(duckdbWorkerEh, { type: 'module' });
    const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
    const db = new duckdb.AsyncDuckDB(logger, bundleWorker);
    await db.instantiate(duckdbWasmEh);
    const conn = await db.connect();
    return { db, conn };
  })();

  return initPromise;
}

/**
 * Turn an arbitrary file name into a safe, unique DuckDB table identifier.
 */
function makeTableName(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[^\p{L}\p{N}_]/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const safe = base.length > 0 ? base : 'dataset';
  datasetCounter += 1;
  return `${safe}_${datasetCounter}`;
}

/**
 * Register raw CSV bytes with DuckDB and create a table. Tries strict
 * mode first; if DuckDB reports a unicode/invalid error, re-registers
 * the file after transcoding from latin1 (covers Windows-1254 Turkish
 * Excel exports) and retries.
 */
/**
 * Check whether raw bytes are valid UTF-8. If not, transcode from
 * latin1 (single-byte superset that covers Windows-1254 Turkish
 * exports) to UTF-8 so DuckDB can parse without unicode errors.
 */
function ensureUtf8(buffer: ArrayBuffer): Uint8Array {
  const bytes = new Uint8Array(buffer);
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return bytes; // already valid UTF-8
  } catch {
    // Decode each byte as its latin1 code point → re-encode as UTF-8.
    const latin1 = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    return new TextEncoder().encode(latin1);
  }
}

async function insertCsvAsTable(
  h: DuckDbHandles,
  csvBuffer: ArrayBuffer,
  tableName: string,
): Promise<void> {
  const virtualPath = `${tableName}.csv`;
  const safeBytes = ensureUtf8(csvBuffer);
  await h.db.registerFileBuffer(virtualPath, safeBytes);

  await h.conn.query(`
    CREATE TABLE "${tableName}" AS
    SELECT * FROM read_csv_auto('${virtualPath}',
      header = true,
      ignore_errors = true,
      all_varchar = true
    )
  `);
}

/**
 * Convert an XLSX/XLS file to CSV via SheetJS (first sheet only),
 * then feed the CSV to DuckDB's native reader.
 */

/**
 * After creating an all_varchar table, build a typed VIEW on top.
 * Numeric-looking columns get TRY_CAST to DOUBLE so aggregations
 * (SUM, AVG, etc.) work. The raw table is kept intact; the view
 * is zero-copy in DuckDB.
 *
 * Returns the view name (used as the dataset id going forward).
 */
/**
 * Supported date formats, probed in priority order. Each entry knows how
 * to produce a castable expression from a canonical (trimmed, empty→NULL)
 * input; the first format with no parse failures wins for that column.
 */
const DATE_FORMATS: { key: string; expr: (canon: string) => string }[] = [
  { key: 'date_iso',      expr: (c) => `TRY_CAST(${c} AS DATE)` },
  { key: 'date_tr_dot',   expr: (c) => `try_strptime(${c}, '%d.%m.%Y')` },
  { key: 'date_tr_slash', expr: (c) => `try_strptime(${c}, '%d/%m/%Y')` },
  { key: 'date_tr_dash',  expr: (c) => `try_strptime(${c}, '%d-%m-%Y')` },
];

/**
 * Minimum share of non-empty rows that must successfully cast for a
 * column to be classified as that type. Stray pivot artefacts like
 * "Genel Toplam" or "(boş)" fall through this threshold and become
 * NULL in the typed view — correct behaviour for BI aggregation.
 */
const PROBE_MIN_RATIO = 0.9;

/**
 * Build probe expressions for a single column to detect its actual type.
 * A type wins if ≥PROBE_MIN_RATIO of non-empty rows cast successfully.
 * Empty/whitespace-only strings are treated as null-equivalent.
 */
function buildTypeProbes(col: string): string {
  const esc = escId(col);
  // Canonical value: trimmed, empty-string collapsed to NULL.
  const canon = `NULLIF(TRIM(${esc}), '')`;
  const nonEmpty = `COUNT(${canon})`;

  const probe = (key: string, castExpr: string, extraHit?: string): string => {
    const hits = `COUNT(CASE WHEN ${castExpr} IS NOT NULL THEN 1 END)`;
    const ratioOk = `${hits} * 1.0 >= ${nonEmpty} * ${PROBE_MIN_RATIO}`;
    const extraCond = extraHit
      ? ` AND COUNT(CASE WHEN ${extraHit} THEN 1 END) > 0`
      : '';
    return `(${hits} > 0 AND ${ratioOk}${extraCond}) AS ${escId(col + '__' + key)}`;
  };

  const parts: string[] = [];
  // Standard numeric: 1234.56
  parts.push(probe('std_num', `TRY_CAST(${canon} AS DOUBLE)`));
  // Turkish numeric: 1.234,56 — require a comma to avoid false-positives.
  const trNorm = `REPLACE(REPLACE(${canon}, '.', ''), ',', '.')`;
  parts.push(probe('tr_num', `TRY_CAST(${trNorm} AS DOUBLE)`, `${esc} LIKE '%,%'`));
  // Dates — probe each supported format.
  for (const { key, expr } of DATE_FORMATS) {
    parts.push(probe(key, expr(canon)));
  }
  return parts.join(', ');
}

/**
 * After creating an all_varchar table, build a typed VIEW on top.
 * Detects standard numeric, Turkish-formatted numeric, and date columns.
 * When `overrides` contains an entry for a column, the override wins over
 * auto-detection. The raw table is kept intact; the view is zero-copy.
 *
 * Returns the view name (used as the dataset id going forward).
 */
async function createTypedView(
  h: DuckDbHandles,
  rawTable: string,
  overrides?: ColumnOverrides,
): Promise<string> {
  const viewName = `${rawTable}_v`;
  const schema = await h.conn.query(`DESCRIBE "${rawTable}"`);
  const cols = schema.toArray().map((r) => {
    const json = r.toJSON() as Record<string, unknown>;
    return String(json.column_name ?? '');
  });

  await h.conn.query(`DROP VIEW IF EXISTS "${viewName}"`);

  // Only run type probes for columns that don't have a manual override —
  // cheaper, and avoids a probe query when every column is overridden.
  const probeCols = cols.filter((c) => !overrides?.[c]);
  const probeRow = probeCols.length === 0
    ? undefined
    : (await (async () => {
        const probeResults = await h.conn.query(
          `SELECT ${probeCols.map(buildTypeProbes).join(', ')} FROM "${rawTable}"`,
        );
        return probeResults.toArray()[0]?.toJSON() as
          | Record<string, unknown>
          | undefined;
      })());

  const toBool = (v: unknown): boolean => v === true || v === 'true';

  const finalCols = cols.map((col) => {
    const override = overrides?.[col];
    if (override) return buildOverrideExpr(col, override);

    const esc = escId(col);
    const canon = `NULLIF(TRIM(${esc}), '')`;
    if (toBool(probeRow?.[`${col}__std_num`])) {
      return `TRY_CAST(${canon} AS DOUBLE) AS ${esc}`;
    }
    if (toBool(probeRow?.[`${col}__tr_num`])) {
      return `TRY_CAST(REPLACE(REPLACE(${canon}, '.', ''), ',', '.') AS DOUBLE) AS ${esc}`;
    }
    for (const { key, expr } of DATE_FORMATS) {
      if (toBool(probeRow?.[`${col}__${key}`])) {
        return `CAST(${expr(canon)} AS DATE) AS ${esc}`;
      }
    }
    return esc;
  });

  await h.conn.query(`
    CREATE VIEW "${viewName}" AS
    SELECT ${finalCols.join(', ')} FROM "${rawTable}"
  `);

  return viewName;
}



const CHUNK_SIZE = 10_000;

type XlsxParseContext = {
  sheet: XLSX.WorkSheet;
  range: XLSX.Range;
  percentColumns: Set<number>;
};

/**
 * Parse XLSX workbook and return sheet context for chunked reading.
 * Does NOT build a giant string — callers iterate chunks.
 */
function prepareXlsx(buffer: ArrayBuffer): XlsxParseContext {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error('XLSX file contains no sheets');
  const sheet = wb.Sheets[sheetName];
  if (!sheet) throw new Error(`XLSX sheet "${sheetName}" is empty`);

  const range = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1');
  const percentColumns = new Set<number>();

  if (range.e.r >= 1) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r: 1, c });
      const cell = sheet[addr] as XLSX.CellObject | undefined;
      if (cell?.t === 'n' && (cell.w ?? '').includes('%')) {
        percentColumns.add(c);
      }
    }
  }

  return { sheet, range, percentColumns };
}

/**
 * Convert a range of sheet rows [startRow, endRow) into a CSV string.
 * If includeHeader is true, row 0 of the range is the header row.
 */
function sheetRowsToCsv(
  ctx: XlsxParseContext,
  startRow: number,
  endRow: number,
  includeHeader: boolean,
): string {
  const lines: string[] = [];
  if (includeHeader) {
    lines.push(buildCsvRow(ctx, ctx.range.s.r));
  }

  for (let r = startRow; r < endRow && r <= ctx.range.e.r; r++) {
    lines.push(buildCsvRow(ctx, r));
  }

  return lines.join('\n');
}

function buildCsvRow(ctx: XlsxParseContext, r: number): string {
  const cells: string[] = [];
  for (let c = ctx.range.s.c; c <= ctx.range.e.c; c++) {
    const addr = XLSX.utils.encode_cell({ r, c });
    const cell = ctx.sheet[addr] as XLSX.CellObject | undefined;
    if (!cell) { cells.push(''); continue; }

    let text: string;
    if (cell.t === 'd') {
      const d = cell.v as Date;
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      text = `${yyyy}-${mm}-${dd}`;
    } else if (cell.t === 'n') {
      const n = cell.v as number;
      // Standard format for DuckDB — no locale formatting
      text = ctx.percentColumns.has(c) ? String(n * 100) : String(n);
    } else {
      text = cell.v != null ? String(cell.v) : '';
    }

    if (text.includes(',') || text.includes('"') || text.includes('\n')) {
      text = '"' + text.replace(/"/g, '""') + '"';
    }
    cells.push(text);
  }
  return cells.join(',');
}

/**
 * Insert XLSX data into DuckDB in chunks of CHUNK_SIZE rows.
 * Each chunk is encoded to CSV, registered as a virtual file,
 * inserted, then discarded — keeps memory flat.
 */
async function insertXlsxChunked(
  h: DuckDbHandles,
  ctx: XlsxParseContext,
  tableName: string,
): Promise<void> {
  const firstDataRow = ctx.range.s.r + 1; // skip header
  const totalDataRows = ctx.range.e.r - ctx.range.s.r; // exclude header
  const encoder = new TextEncoder();
  let chunkIdx = 0;

  for (let offset = 0; offset < totalDataRows; offset += CHUNK_SIZE) {
    const startRow = firstDataRow + offset;
    const endRow = Math.min(startRow + CHUNK_SIZE, ctx.range.e.r + 1);
    const csvChunk = sheetRowsToCsv(ctx, startRow, endRow, true);
    const csvBytes = encoder.encode(csvChunk);

    const virtualPath = `${tableName}_chunk${chunkIdx}.csv`;
    await h.db.registerFileBuffer(virtualPath, csvBytes);

    if (chunkIdx === 0) {
      // First chunk — create the table
      await h.conn.query(`
        CREATE TABLE "${tableName}" AS
        SELECT * FROM read_csv_auto('${virtualPath}',
          header = true, ignore_errors = true, all_varchar = true
        )
      `);
    } else {
      // Subsequent chunks — append
      await h.conn.query(`
        INSERT INTO "${tableName}"
        SELECT * FROM read_csv_auto('${virtualPath}',
          header = true, ignore_errors = true, all_varchar = true
        )
      `);
    }

    await h.db.dropFile(virtualPath);
    chunkIdx++;
  }
}

/** Build a bounded preview (row count + column meta + first N rows). */
async function buildPreview(
  handles: DuckDbHandles,
  tableName: string,
  limit: number,
): Promise<DatasetPreview> {
  const countResult = await handles.conn.query(
    `SELECT COUNT(*)::BIGINT AS n FROM "${tableName}"`,
  );
  const countRow = countResult.toArray()[0];
  const rowCount = countRow ? Number(countRow.n) : 0;

  const schemaResult = await handles.conn.query(`DESCRIBE "${tableName}"`);
  const pctCols = percentColumnsMap.get(tableName);
  const columns: ColumnMeta[] = schemaResult.toArray().map((row) => {
    const json = row.toJSON() as Record<string, unknown>;
    const name = String(json.column_name ?? '');
    const col: ColumnMeta = {
      name,
      sqlType: String(json.column_type ?? ''),
    };
    if (pctCols?.has(name)) col.displayFormat = 'percent';
    return col;
  });

  const rowsResult = await handles.conn.query(
    `SELECT * FROM "${tableName}" LIMIT ${Math.max(0, Math.floor(limit))}`,
  );
  const rows = rowsResult.toArray().map((row) => {
    const json = row.toJSON() as Record<string, unknown>;
    // BigInts cannot be structured-cloned through Comlink in some paths;
    // serialize to string at the worker boundary for safety.
    for (const key of Object.keys(json)) {
      const v = json[key];
      if (typeof v === 'bigint') {
        json[key] = v.toString();
      }
    }
    return json;
  });

  return { datasetId: tableName, rowCount, columns, rows };
}

// ---------------------------------------------------------------------------
// LRU Query Cache + dev-panel metrics
// ---------------------------------------------------------------------------
const LRU_MAX = 64;
const queryCache = new Map<string, QueryResult>();

const metrics = {
  hits: 0,
  misses: 0,
  /** Per-query duration in ms; capped at the last 30 entries. */
  durations: [] as number[],
};

function lruGet(key: string): QueryResult | undefined {
  const val = queryCache.get(key);
  if (val) {
    // Move to end (most recently used)
    queryCache.delete(key);
    queryCache.set(key, val);
    metrics.hits++;
  } else {
    metrics.misses++;
  }
  return val;
}

function recordDuration(ms: number): void {
  metrics.durations.push(ms);
  if (metrics.durations.length > 30) metrics.durations.shift();
}

function lruSet(key: string, val: QueryResult): void {
  if (queryCache.has(key)) queryCache.delete(key);
  queryCache.set(key, val);
  if (queryCache.size > LRU_MAX) {
    // Delete oldest (first) entry
    const oldest = queryCache.keys().next().value as string;
    queryCache.delete(oldest);
  }
}

/**
 * Invalidate all cache entries for a given dataset. Matches both the
 * normal-mode key shape (`${source}:${hash}`) and the compare-mode
 * shape (`compare:${source}:...`); callers that clear the compare
 * config rely on the latter (D-020 follow-up).
 */
function lruInvalidate(source: string): void {
  const normalPrefix = source + ':';
  const comparePrefix = 'compare:' + source + ':';
  for (const [key] of queryCache) {
    if (key.startsWith(normalPrefix) || key.startsWith(comparePrefix)) {
      queryCache.delete(key);
    }
  }
}

// ---------------------------------------------------------------------------
// Profile cache (per dataset id)
// ---------------------------------------------------------------------------
const profileCache = new Map<string, ColumnProfile[]>();

function profileInvalidate(datasetId: string): void {
  profileCache.delete(datasetId);
}

// ---------------------------------------------------------------------------
// QuerySpec → SQL
// ---------------------------------------------------------------------------

// `buildSql` lives in `src/engine/build-sql.ts` so the main thread can
// preview it (Show SQL toggle in WidgetSettingsModal) without an RPC.

// ---------------------------------------------------------------------------
// Execute query
// ---------------------------------------------------------------------------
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

  const rows: QueryResultRow[] = result.toArray().map((row) => {
    const json = row.toJSON() as Record<string, unknown>;
    for (const k of Object.keys(json)) {
      if (typeof json[k] === 'bigint') json[k] = Number(json[k]);
    }
    return json;
  });

  const qr: QueryResult = {
    specHash: hashSpec(spec),
    rows,
    rowCount: rows.length,
    durationMs,
  };

  lruSet(key, qr);
  return qr;
}

/** Public Comlink API exposed to the main thread. */
export type QueryWorkerApi = {
  ping(): Promise<string>;
  loadFile(file: File): Promise<DatasetPreview>;
  getPreview(datasetId: string, limit?: number): Promise<DatasetPreview>;
  executeQuery(spec: QuerySpec): Promise<QueryResult>;
  invalidateCache(source: string): Promise<void>;
  profileDataset(datasetId: string): Promise<ColumnProfile[]>;
  invalidateProfile(datasetId: string): Promise<void>;
  distinctValues(req: DistinctValuesRequest): Promise<DistinctValuesResult>;
  /**
   * Rebuild the typed view for `datasetId` using the supplied overrides.
   * Pass an empty object to clear all overrides and fall back to auto-detect.
   * Invalidates the query and profile caches for this dataset and returns a
   * fresh preview with updated column types.
   */
  applyColumnOverrides(
    datasetId: string,
    overrides: ColumnOverrides,
  ): Promise<DatasetPreview>;
  /**
   * Cheap row-count probe used to gate large exports. Same WHERE shape as
   * `exportFilteredRows`, no projection / no XLSX serialization.
   */
  getExportRowCount(req: ExportRequest): Promise<ExportRowCountResult>;
  /**
   * Materialize the filtered rows of a dataset and serialize them as an
   * XLSX workbook. Throws when row count exceeds the hard cap (1 000 000,
   * matching Excel's own .xlsx limit). Caller is expected to call
   * `getExportRowCount` first for warn-threshold UX (D-023).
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

/** Snapshot of the worker's per-session counters (D-029). */
export type WorkerMetrics = {
  hits: number;
  misses: number;
  /** Last 30 query durations in ms, oldest first. */
  durations: number[];
  cacheSize: number;
};

/** Hard row cap for Excel export — matches Excel's own .xlsx limit. */
const MAX_EXPORT_ROWS = 1_000_000;

const api: QueryWorkerApi = {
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
      // Map column indices to column names from the header row
      if (ctx.percentColumns.size > 0) {
        const headerCsv = buildCsvRow(ctx, ctx.range.s.r);
        const headers = headerCsv.split(',');
        const names = new Set<string>();
        for (const idx of ctx.percentColumns) {
          const name = headers[idx]?.replace(/^"|"$/g, '');
          if (name) names.add(name);
        }
        percentColumnsMap.set(tableName, names);
      }
    } else {
      throw new Error(`Unsupported file type: ${file.name}`);
    }

    // Create a typed view on top of the raw all_varchar table.
    // Numeric columns get TRY_CAST(→ DOUBLE), strings stay VARCHAR.
    // All queries and previews use the view, not the raw table.
    const viewName = await createTypedView(h, tableName);
    rawTableMap.set(viewName, tableName);
    // Carry percent metadata over to the view name
    const pctNames = percentColumnsMap.get(tableName);
    if (pctNames) percentColumnsMap.set(viewName, pctNames);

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

  async profileDataset(datasetId) {
    const cached = profileCache.get(datasetId);
    if (cached) return cached;

    const h = await ensureDuckDb();
    const schemaResult = await h.conn.query(`DESCRIBE "${datasetId}"`);
    const columns: ColumnMeta[] = schemaResult.toArray().map((row) => {
      const json = row.toJSON() as Record<string, unknown>;
      return {
        name: String(json.column_name ?? ''),
        sqlType: String(json.column_type ?? ''),
      };
    });
    const profile = await runProfileWithConnection(h.conn, datasetId, columns);
    profileCache.set(datasetId, profile);
    return profile;
  },

  async invalidateProfile(datasetId) {
    profileInvalidate(datasetId);
  },

  async applyColumnOverrides(datasetId, overrides) {
    const h = await ensureDuckDb();
    const rawTable = rawTableMap.get(datasetId);
    if (!rawTable) {
      throw new Error(`Unknown dataset: ${datasetId}`);
    }
    // createTypedView drops the existing view and rebuilds it under the
    // same name (<rawTable>_v), so the datasetId stays stable.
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

    // Read the dataset's full column list so we can validate the visible
    // subset and fall back to the full schema when none was passed.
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
        const result = await h.conn.query(sql);
        const rows = result.toArray().map((row) => {
          const json = row.toJSON() as Record<string, unknown>;
          for (const k of Object.keys(json)) {
            if (typeof json[k] === 'bigint') json[k] = Number(json[k]);
          }
          return json;
        });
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
    return {
      hits: metrics.hits,
      misses: metrics.misses,
      durations: [...metrics.durations],
      cacheSize: queryCache.size,
    };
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

    const rows: QueryResultRow[] = result.toArray().map((row) => {
      const json = row.toJSON() as Record<string, unknown>;
      for (const k of Object.keys(json)) {
        if (typeof json[k] === 'bigint') json[k] = Number(json[k]);
      }
      return json;
    });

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

Comlink.expose(api);
