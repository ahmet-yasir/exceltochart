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
/** Per-table metadata: which columns (by name) are percentage-formatted. */
const percentColumnsMap = new Map<string, Set<string>>();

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

// Döngü içi performans maliyetini önlemek için formatlayıcıları önbelleğe alıyoruz.
// toLocaleString() her çağrıda yeni bir Intl instance'ı yaratır, bu da 68k satırda felakettir.
const trNumberFormatter = new Intl.NumberFormat('tr-TR');

type XlsxParseResult = {
  csv: string;
  /** Column indices (0-based) that are percentage-formatted in Excel. */
  percentColumns: Set<number>;
};

function parseXlsx(buffer: ArrayBuffer): XlsxParseResult {
  // cellDates:true → date cells get t='d' with JS Date in v
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('XLSX file contains no sheets');
  }
  const sheet = wb.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`XLSX sheet "${sheetName}" is empty`);
  }

  const range = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1');
  const rows: string[] = [];
  const percentColumns = new Set<number>();

  // Detect percentage columns from first data row
  if (range.e.r >= 1) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r: 1, c });
      const cell = sheet[addr] as XLSX.CellObject | undefined;
      if (cell?.t === 'n' && (cell.w ?? '').includes('%')) {
        percentColumns.add(c);
      }
    }
  }

  for (let r = range.s.r; r <= range.e.r; r++) {
    const cells: string[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = sheet[addr] as XLSX.CellObject | undefined;
      if (!cell) {
        cells.push('');
        continue;
      }

      let text: string;
      if (cell.t === 'd') {
        const d = cell.v as Date;
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        text = `${dd}.${mm}.${d.getFullYear()}`;
      } else if (cell.t === 'n') {
        const n = cell.v as number;
        if (percentColumns.has(c)) {
          // Store as plain number (0.5 → 50), no % sign
          text = trNumberFormatter.format(n * 100);
        } else {
          text = trNumberFormatter.format(n);
        }
      } else {
        text = cell.v != null ? String(cell.v) : '';
      }

      if (text.includes(',') || text.includes('"') || text.includes('\n')) {
        text = '"' + text.replace(/"/g, '""') + '"';
      }
      cells.push(text);
    }
    rows.push(cells.join(','));
  }

  return { csv: rows.join('\n'), percentColumns };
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
      const { csv, percentColumns } = parseXlsx(buffer);
      const encoder = new TextEncoder();
      const csvBuffer = encoder.encode(csv).buffer as ArrayBuffer;
      await insertCsvAsTable(h, csvBuffer, tableName);
      // Map column indices to column names from the header row
      if (percentColumns.size > 0) {
        const headerLine = csv.split('\n')[0] ?? '';
        const headers = headerLine.split(',');
        const names = new Set<string>();
        for (const idx of percentColumns) {
          const name = headers[idx]?.replace(/^"|"$/g, '');
          if (name) names.add(name);
        }
        percentColumnsMap.set(tableName, names);
      }
    } else {
      throw new Error(`Unsupported file type: ${file.name}`);
    }
    return buildPreview(h, tableName, 1000);
  },

  async getPreview(datasetId, limit = 1000) {
    const h = await ensureDuckDb();
    return buildPreview(h, datasetId, limit);
  },
};

Comlink.expose(api);
