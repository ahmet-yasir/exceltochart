import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { QuerySpec, QueryResult } from '@/types/query';
import { hashSpec } from '@/engine/spec-hash';
import {
  getQueryWorker,
  getWorkerGeneration,
  subscribeToWorkerGeneration,
} from '@/engine/worker-client';
import { useModeStore } from '@/store/mode-store';
import { useCompareConfigStore } from '@/store/compare-config-store';
import { formatPeriod } from '@/features/compare/format-period';

type UseQueryResultReturn = {
  data: QueryResult | null;
  isLoading: boolean;
  error: string | null;
};

/**
 * Subscribe a widget to a QuerySpec. Re-executes when the spec changes
 * (compared by hash). Debounces rapid changes (e.g. filter typing).
 *
 * Compare-mode dispatch (D-020): when the active mode is `'compare'`
 * and a CompareConfig has been saved for the dataset, this hook
 * routes through `executeCompareQuery` instead of `executeQuery`.
 * Result rows then carry a `__period__` field and `compareMeta` is
 * populated; widgets pivot the rows for two-series rendering.
 *
 * Compare mode without a saved config returns `data=null` so widgets
 * render their loading / empty state until the user clicks
 * "Karşılaştır" in the config panel.
 */
export function useQueryResult(
  spec: QuerySpec | null,
  debounceMs = 150,
): UseQueryResultReturn {
  const { t } = useTranslation();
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

  const mode = useModeStore((s) => s.mode);
  const compareConfig = useCompareConfigStore((s) => s.config);
  const useCompare = mode === 'compare' && compareConfig !== null;
  const compareKey = useCompare
    ? `${compareConfig.dateColumn}|${compareConfig.granularity}|${compareConfig.periodA.year}-${compareConfig.periodA.sub ?? 0}|${compareConfig.periodB.year}-${compareConfig.periodB.sub ?? 0}`
    : null;
  const specKey = spec ? hashSpec(spec) : null;

  useEffect(() => {
    if (!spec) {
      // Invalidate latestHash so any in-flight promise can't sneak a
      // stale result in after the spec drops out from under us.
      latestHash.current = null;
      setData((prev) => (prev === null ? prev : null));
      setIsLoading((prev) => (prev ? false : prev));
      setError((prev) => (prev === null ? prev : null));
      return;
    }

    if (mode === 'compare' && !compareConfig) {
      // User is in compare mode but hasn't picked periods yet — no
      // sensible query to run. Same dispatchKey-invalidation discipline
      // as the no-spec branch above so a previously-issued compare
      // promise can't repaint stale rows after the user clicks Temizle.
      latestHash.current = null;
      setData((prev) => (prev === null ? prev : null));
      setIsLoading((prev) => (prev ? false : prev));
      setError((prev) => (prev === null ? prev : null));
      return;
    }

    const currentHash = hashSpec(spec);
    const dispatchKey = useCompare
      ? `compare:${currentHash}|${compareKey}`
      : currentHash;
    latestHash.current = dispatchKey;

    // Don't re-fetch if we already have this result from the live worker.
    if (
      data?.specHash === dispatchKey &&
      dataGeneration.current === generation
    )
      return;

    setIsLoading(true);
    setError(null);

    const timer = setTimeout(() => {
      const worker = getQueryWorker();
      const promise: Promise<QueryResult> = useCompare
        ? worker.executeCompareQuery(spec, compareConfig, {
            labelA: formatPeriod(t, compareConfig.granularity, compareConfig.periodA),
            labelB: formatPeriod(t, compareConfig.granularity, compareConfig.periodB),
          })
        : worker.executeQuery(spec);

      promise
        .then((result) => {
          if (latestHash.current === dispatchKey) {
            dataGeneration.current = generation;
            // Pin the dispatchKey on the cached result so the early-return
            // above stays consistent across mode flips on the same spec.
            setData({ ...result, specHash: dispatchKey });
            setIsLoading(false);
          }
        })
        .catch((err: unknown) => {
          if (latestHash.current === dispatchKey) {
            setError(err instanceof Error ? err.message : String(err));
            setIsLoading(false);
          }
        });
    }, debounceMs);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specKey, debounceMs, generation, useCompare, compareKey, mode]);

  return { data, isLoading, error };
}
