import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { QuerySpec, QueryResult } from '@/types/query';
import { hashSpec } from '@/engine/spec-hash';
import {
  getQueryWorker,
  getWorkerGeneration,
  subscribeToWorkerGeneration,
} from '@/engine/worker-client';

type UseQueryResultReturn = {
  data: QueryResult | null;
  isLoading: boolean;
  error: string | null;
};

/**
 * Subscribe a widget to a QuerySpec. Re-executes when the spec changes
 * (compared by hash). Debounces rapid changes (e.g. filter typing).
 */
export function useQueryResult(
  spec: QuerySpec | null,
  debounceMs = 150,
): UseQueryResultReturn {
  const [data, setData] = useState<QueryResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Track the latest spec hash to ignore stale responses, and the worker
  // generation that produced our cached `data` so we know when a respawn
  // has invalidated it.
  const latestHash = useRef<string | null>(null);
  const dataGeneration = useRef<number>(-1);

  // Re-execute when the worker is respawned after a crash. The cache lives
  // in the worker so a generation bump means our last result is stale.
  const generation = useSyncExternalStore(
    subscribeToWorkerGeneration,
    getWorkerGeneration,
    getWorkerGeneration,
  );

  useEffect(() => {
    if (!spec) {
      setData(null);
      setIsLoading(false);
      setError(null);
      latestHash.current = null;
      return;
    }

    const currentHash = hashSpec(spec);
    latestHash.current = currentHash;

    // Don't re-fetch if we already have this result from the live worker.
    if (
      data?.specHash === currentHash &&
      dataGeneration.current === generation
    )
      return;

    setIsLoading(true);
    setError(null);

    const timer = setTimeout(() => {
      const worker = getQueryWorker();
      worker
        .executeQuery(spec)
        .then((result) => {
          // Only update if this is still the latest request
          if (latestHash.current === currentHash) {
            dataGeneration.current = generation;
            setData(result);
            setIsLoading(false);
          }
        })
        .catch((err: unknown) => {
          if (latestHash.current === currentHash) {
            setError(err instanceof Error ? err.message : String(err));
            setIsLoading(false);
          }
        });
    }, debounceMs);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec ? hashSpec(spec) : null, debounceMs, generation]);

  return { data, isLoading, error };
}
