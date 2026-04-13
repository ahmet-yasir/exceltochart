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

import type { ColumnMeta, DatasetPreview } from '@/types/dataset';

type DuckDbHandles = {
  db: duckdb.AsyncDuckDB;
  conn: duckdb.AsyncDuckDBConnection;
};

let handles: DuckDbHandles | null = null;
let datasetCounter = 0;

/**
 * Lazily boot DuckDB-WASM. The nested worker is spawned from *inside*
 * this worker so the entire engine stack stays off the main thread.
 */
async function ensureDuckDb(): Promise<DuckDbHandles> {
  if (handles) return handles;

  const bundleWorker = new Worker(duckdbWorkerEh, { type: 'module' });
  const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
  const db = new duckdb.AsyncDuckDB(logger, bundleWorker);
  await db.instantiate(duckdbWasmEh);
  const conn = await db.connect();

  handles = { db, conn };
  return handles;
}

/**
 * Turn an arbitrary file name into a safe, unique DuckDB table identifier.
 */
function makeTableName(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-zA-Z0-9_]/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  const safe = base.length > 0 ? base : 'dataset';
  datasetCounter += 1;
  return `${safe}_${datasetCounter}`;
}

/**
 * Decode raw bytes to a UTF-8 string. If the file is not valid UTF-8
 * (common with Turkish Excel exports which use Windows-1254), fall
 * back to windows-1254 → latin1. The result is always clean UTF-8
 * text that DuckDB can parse without unicode errors.
 */
function decodeToUtf8(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const utf8 = new TextDecoder('utf-8', { fatal: true });
  try {
    return utf8.decode(bytes);
  } catch {
    // Not valid UTF-8 — try Windows-1254 (Turkish superset of latin1)
    const win1254 = new TextDecoder('windows-1254', { fatal: false });
    return win1254.decode(bytes);
  }
}

/**
 * Register a CSV buffer as a virtual file and load it into a DuckDB
 * table using DuckDB's native CSV reader. Handles encoding detection
 * so non-UTF-8 files (e.g. Turkish Windows-1254) work correctly.
 */
async function insertCsvAsTable(
  h: DuckDbHandles,
  csvBuffer: ArrayBuffer,
  tableName: string,
): Promise<void> {
  const csvText = decodeToUtf8(csvBuffer);
  const encoder = new TextEncoder();
  const virtualPath = `${tableName}.csv`;
  await h.db.registerFileBuffer(virtualPath, encoder.encode(csvText));
  await h.conn.query(`
    CREATE TABLE "${tableName}" AS
    SELECT * FROM read_csv_auto('${virtualPath}', header = true)
  `);
}

/**
 * Convert an XLSX/XLS file to CSV via SheetJS (first sheet only),
 * then feed the CSV to DuckDB's native reader.
 */
function xlsxToCsv(buffer: ArrayBuffer): string {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('XLSX file contains no sheets');
  }
  const sheet = wb.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`XLSX sheet "${sheetName}" is empty`);
  }
  return XLSX.utils.sheet_to_csv(sheet);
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
  const columns: ColumnMeta[] = schemaResult.toArray().map((row) => {
    const json = row.toJSON() as Record<string, unknown>;
    return {
      name: String(json.column_name ?? ''),
      sqlType: String(json.column_type ?? ''),
    };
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

/** Public Comlink API exposed to the main thread. */
export type QueryWorkerApi = {
  ping(): Promise<string>;
  loadFile(file: File): Promise<DatasetPreview>;
  getPreview(datasetId: string, limit?: number): Promise<DatasetPreview>;
};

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
      const csvText = xlsxToCsv(buffer);
      const encoder = new TextEncoder();
      const csvBuffer = encoder.encode(csvText).buffer as ArrayBuffer;
      await insertCsvAsTable(h, csvBuffer, tableName);
    } else {
      throw new Error(`Unsupported file type: ${file.name}`);
    }
    return buildPreview(h, tableName, 100);
  },

  async getPreview(datasetId, limit = 100) {
    const h = await ensureDuckDb();
    return buildPreview(h, datasetId, limit);
  },
};

Comlink.expose(api);
