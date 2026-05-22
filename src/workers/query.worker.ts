/// <reference lib="webworker" />
/**
 * Query worker entry. After R-2 (audit revisions) this file is a thin
 * Comlink bootstrap — the actual work is split across:
 *
 *  - `./api.ts`             — Comlink RPC surface (`QueryWorkerApi`)
 *  - `./file-ingest.ts`     — CSV / XLSX ingest + typed-view rebuild
 *  - `./cache.ts`           — LRU query cache + dev-panel metrics
 *  - `./duckdb-handles.ts`  — DuckDB-WASM lifecycle (bundled assets)
 *  - `./arrow-utils.ts`     — Arrow → JS row coercion helper
 *
 * The original 938-line worker breached brief §7's 300-line rule
 * threefold. External consumers (`@/components/DevPanel`,
 * `@/engine/worker-client`) still import `QueryWorkerApi` and
 * `WorkerMetrics` from this path, so we re-export them here.
 *
 * React NEVER sees raw rows — only `DatasetPreview` aggregates
 * (≤ 1000 rows) or `QueryResult` aggregates (≤ widget.limit rows).
 */
import * as Comlink from 'comlink';
import { api } from './api';

export type { QueryWorkerApi, WorkerMetrics } from './api';

Comlink.expose(api);
