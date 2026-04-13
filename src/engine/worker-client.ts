import * as Comlink from 'comlink';
import type { QueryWorkerApi } from '@/workers/query.worker';

/**
 * Main-thread handle to the query worker. A single instance is reused
 * across the app — Phase 2 will add lifecycle management (crash recovery,
 * warm-start) per the brief's success criteria.
 */
let remote: Comlink.Remote<QueryWorkerApi> | null = null;

export function getQueryWorker(): Comlink.Remote<QueryWorkerApi> {
  if (remote) return remote;

  const worker = new Worker(
    new URL('../workers/query.worker.ts', import.meta.url),
    { type: 'module', name: 'query-worker' },
  );
  remote = Comlink.wrap<QueryWorkerApi>(worker);
  return remote;
}
