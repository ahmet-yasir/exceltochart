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
import Papa from 'papaparse';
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

/** Parse a CSV file in-worker using PapaParse. */
function parseCsv(text: string): Array<Record<string, unknown>> {
  const result = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });
  if (result.errors.length > 0) {
    const first = result.errors[0];
    throw new Error(`CSV parse error: ${first?.message ?? 'unknown'}`);
  }
  return result.data;
}

/** Parse an XLSX file in-worker using SheetJS. Reads the first sheet only. */
function parseXlsx(buffer: ArrayBuffer): Array<Record<string, unknown>> {
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('XLSX file contains no sheets');
  }
  const sheet = wb.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`XLSX sheet "${sheetName}" is empty`);
  }
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: null,
  });
}

/**
 * Insert a row array into a new DuckDB table via the JSON virtual-file
 * path. DuckDB handles type inference from the JSON payload.
 */
async function insertRowsAsTable(
  handles: DuckDbHandles,
  rows: Array<Record<string, unknown>>,
  tableName: string,
): Promise<void> {
  if (rows.length === 0) {
    throw new Error('File contains no data rows');
  }
  const json = JSON.stringify(rows);
  const virtualPath = `${tableName}.json`;
  await handles.db.registerFileText(virtualPath, json);
  await handles.conn.insertJSONFromPath(virtualPath, {
    schema: 'main',
    name: tableName,
  });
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

    let rows: Array<Record<string, unknown>>;
    if (lower.endsWith('.csv')) {
      rows = parseCsv(await file.text());
    } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      rows = parseXlsx(await file.arrayBuffer());
    } else {
      throw new Error(`Unsupported file type: ${file.name}`);
    }

    await insertRowsAsTable(h, rows, tableName);
    return buildPreview(h, tableName, 100);
  },

  async getPreview(datasetId, limit = 100) {
    const h = await ensureDuckDb();
    return buildPreview(h, datasetId, limit);
  },
};

Comlink.expose(api);
