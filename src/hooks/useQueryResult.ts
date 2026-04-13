import { useEffect, useRef, useState } from 'react';
import type { QuerySpec, QueryResult } from '@/types/query';
import { hashSpec } from '@/engine/spec-hash';
import { getQueryWorker } from '@/engine/worker-client';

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

  // Track the latest spec hash to ignore stale responses
  const latestHash = useRef<string | null>(null);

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

    // Don't re-fetch if we already have this result
    if (data?.specHash === currentHash) return;

    setIsLoading(true);
    setError(null);

    const timer = setTimeout(() => {
      const worker = getQueryWorker();
      worker
        .executeQuery(spec)
        .then((result) => {
          // Only update if this is still the latest request
          if (latestHash.current === currentHash) {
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
  }, [spec ? hashSpec(spec) : null, debounceMs]);

  return { data, isLoading, error };
}
