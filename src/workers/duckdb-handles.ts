/**
 * DuckDB-WASM lifecycle for the query worker (R-2 from
 * docs/audit/03-revision-targets.md). The bundle URLs are resolved at
 * build time via Vite's `?url` suffix so no runtime CDN fetch ever
 * happens (brief §2 NN-1).
 */
import * as duckdb from '@duckdb/duckdb-wasm';
import duckdbWasmEh from '@duckdb/duckdb-wasm/dist/duckdb-eh.wasm?url';
import duckdbWorkerEh from '@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js?url';

export type DuckDbHandles = {
  db: duckdb.AsyncDuckDB;
  conn: duckdb.AsyncDuckDBConnection;
};

let initPromise: Promise<DuckDbHandles> | null = null;

/**
 * Lazily boot DuckDB-WASM. Uses a singleton promise so concurrent
 * callers (e.g. five widgets mounting at once) all wait on the same
 * init — no duplicate engines.
 */
export function ensureDuckDb(): Promise<DuckDbHandles> {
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
