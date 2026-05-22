/**
 * In-worker caches + dev-panel metrics for the query worker (R-2).
 * Pure module state; no DuckDB / Comlink dependencies so the cache
 * logic is testable in isolation if a future test needs it.
 */
import type { QueryResult } from '@/types/query';
import type { ColumnProfile } from '@/engine/profiler';

const LRU_MAX = 64;
const queryCache = new Map<string, QueryResult>();

const metrics = {
  hits: 0,
  misses: 0,
  /** Per-query duration in ms; capped at the last 30 entries. */
  durations: [] as number[],
};

/** Snapshot of the worker's per-session counters (D-029). */
export type WorkerMetrics = {
  hits: number;
  misses: number;
  /** Last 30 query durations in ms, oldest first. */
  durations: number[];
  cacheSize: number;
};

export function lruGet(key: string): QueryResult | undefined {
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

export function lruSet(key: string, val: QueryResult): void {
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
 * shape (`compare:${source}:...`). Used for whole-dataset operations
 * (typed-view rebuilds, column overrides) where every cached row may
 * have shifted.
 */
export function lruInvalidate(source: string): void {
  const normalPrefix = source + ':';
  const comparePrefix = 'compare:' + source + ':';
  for (const [key] of queryCache) {
    if (key.startsWith(normalPrefix) || key.startsWith(comparePrefix)) {
      queryCache.delete(key);
    }
  }
}

/**
 * Invalidate only the compare-mode entries for a dataset. The normal-
 * mode cache stays intact, which matters when the user toggles the
 * compare config off: the normal dashboard should keep its warm
 * results instead of forcing a fresh DuckDB roundtrip for every
 * widget (R-20).
 */
export function lruInvalidateCompare(source: string): void {
  const comparePrefix = 'compare:' + source + ':';
  for (const [key] of queryCache) {
    if (key.startsWith(comparePrefix)) {
      queryCache.delete(key);
    }
  }
}

export function recordDuration(ms: number): void {
  metrics.durations.push(ms);
  if (metrics.durations.length > 30) metrics.durations.shift();
}

export function getMetricsSnapshot(): WorkerMetrics {
  return {
    hits: metrics.hits,
    misses: metrics.misses,
    durations: [...metrics.durations],
    cacheSize: queryCache.size,
  };
}

const profileCache = new Map<string, ColumnProfile[]>();

export function profileGet(datasetId: string): ColumnProfile[] | undefined {
  return profileCache.get(datasetId);
}

export function profileSet(
  datasetId: string,
  profile: ColumnProfile[],
): void {
  profileCache.set(datasetId, profile);
}

export function profileInvalidate(datasetId: string): void {
  profileCache.delete(datasetId);
}
