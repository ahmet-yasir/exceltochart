import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

/**
 * `useQueryResult` covers the contract between widgets and the worker
 * (R-12). The hook is the only place where mode-switching, compare-config
 * dispatch, debounce, worker-respawn re-fetch, and the reload-bypass
 * meet — exactly the surface the audit flagged as risky to refactor
 * without coverage. These tests pin the observable behavior in place;
 * any of the larger refactors downstream (R-2 worker split, R-20 cache
 * invalidate) must keep this green.
 *
 * Mocks: `@/engine/worker-client` (so we don't spawn a real Web Worker
 * inside jsdom) and `react-i18next` (returns the key verbatim, which is
 * all the hook needs for the compare-period labels).
 *
 * Fake timers + microtask flushing: `advanceTimersByTimeAsync` triggers
 * the debounce setTimeout and flushes the promise microtask queue. A
 * second `flush()` after each advance picks up the trailing
 * `.then` → state-setter chain that React schedules.
 */

const executeQuery = vi.fn();
const executeCompareQuery = vi.fn();
const invalidateCache = vi.fn();
let generation = 0;
const generationListeners = new Set<(g: number) => void>();

vi.mock('@/engine/worker-client', () => ({
  getQueryWorker: () => ({
    executeQuery,
    executeCompareQuery,
    invalidateCache,
  }),
  getWorkerGeneration: () => generation,
  subscribeToWorkerGeneration: (cb: (g: number) => void) => {
    generationListeners.add(cb);
    return () => generationListeners.delete(cb);
  },
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

import { useQueryResult } from '@/hooks/useQueryResult';
import { useModeStore } from '@/store/mode-store';
import { useCompareConfigStore } from '@/store/compare-config-store';
import type { QuerySpec, QueryResult } from '@/types/query';

const baseSpec: QuerySpec = {
  source: 'ds1',
  filters: [],
  groupBy: ['country'],
  metrics: [{ column: 'revenue', aggregation: 'sum', alias: 'metric' }],
};

function makeResult(specHash: string, rows: number = 1): QueryResult {
  return {
    specHash,
    rows: Array.from({ length: rows }, (_, i) => ({ country: `c${i}`, metric: i })),
    rowCount: rows,
    durationMs: 5,
  };
}

function resetStores(): void {
  useModeStore.setState({ mode: 'normal' });
  useCompareConfigStore.setState({ config: null, datasetId: null });
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
  // Drain trailing microtasks (the .then → setState chain).
  await act(async () => {
    await Promise.resolve();
  });
}

describe('useQueryResult', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    executeQuery.mockReset();
    executeCompareQuery.mockReset();
    invalidateCache.mockReset();
    invalidateCache.mockResolvedValue(undefined);
    generation = 0;
    generationListeners.clear();
    resetStores();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns null data and never calls the worker when spec is null', async () => {
    const { result } = renderHook(() => useQueryResult(null, 10));
    await advance(50);
    expect(result.current.data).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBeNull();
    expect(executeQuery).not.toHaveBeenCalled();
  });

  it('debounces the dispatch and resolves with the worker result', async () => {
    executeQuery.mockResolvedValue(makeResult('hash-A'));
    const { result } = renderHook(() => useQueryResult(baseSpec, 100));
    expect(result.current.isLoading).toBe(true);
    expect(executeQuery).not.toHaveBeenCalled();

    await advance(99);
    expect(executeQuery).not.toHaveBeenCalled();

    await advance(1);
    expect(executeQuery).toHaveBeenCalledTimes(1);
    expect(executeQuery).toHaveBeenCalledWith(baseSpec);

    expect(result.current.isLoading).toBe(false);
    expect(result.current.data?.rowCount).toBe(1);
    expect(result.current.error).toBeNull();
  });

  it('ignores a stale in-flight resolve after the spec changed', async () => {
    let resolveFirst!: (r: QueryResult) => void;
    executeQuery.mockImplementationOnce(
      () =>
        new Promise<QueryResult>((res) => {
          resolveFirst = res;
        }),
    );
    executeQuery.mockResolvedValueOnce(makeResult('hash-B'));

    const { result, rerender } = renderHook(
      ({ spec }: { spec: QuerySpec }) => useQueryResult(spec, 10),
      { initialProps: { spec: baseSpec } },
    );
    await advance(10);
    expect(executeQuery).toHaveBeenCalledTimes(1);

    const next: QuerySpec = { ...baseSpec, groupBy: ['region'] };
    rerender({ spec: next });
    await advance(10);
    expect(executeQuery).toHaveBeenCalledTimes(2);

    await act(async () => {
      resolveFirst(makeResult('hash-A-stale', 99));
      await Promise.resolve();
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.data?.rowCount).toBe(1);
  });

  it('returns data=null in compare mode when no compareConfig is set', async () => {
    useModeStore.setState({ mode: 'compare' });

    const { result } = renderHook(() => useQueryResult(baseSpec, 10));
    await advance(20);
    expect(result.current.data).toBeNull();
    expect(result.current.isLoading).toBe(false);
    expect(executeQuery).not.toHaveBeenCalled();
    expect(executeCompareQuery).not.toHaveBeenCalled();
  });

  it('routes through executeCompareQuery in compare mode with a config', async () => {
    useModeStore.setState({ mode: 'compare' });
    useCompareConfigStore.setState({
      datasetId: 'ds1',
      config: {
        datasetId: 'ds1',
        dateColumn: 'order_date',
        granularity: 'monthly',
        periodA: { year: 2025, sub: 3 },
        periodB: { year: 2025, sub: 4 },
        updatedAt: 0,
      },
    });
    executeCompareQuery.mockResolvedValue(makeResult('compare-hash'));

    const { result } = renderHook(() => useQueryResult(baseSpec, 10));
    await advance(10);

    expect(executeQuery).not.toHaveBeenCalled();
    expect(executeCompareQuery).toHaveBeenCalledTimes(1);
    const [spec, config, labels] = executeCompareQuery.mock.calls[0]!;
    expect(spec).toEqual(baseSpec);
    expect(config.dateColumn).toBe('order_date');
    expect(labels).toEqual({ labelA: expect.any(String), labelB: expect.any(String) });

    expect(result.current.isLoading).toBe(false);
    expect(result.current.data?.specHash).toContain('compare:');
  });

  it('re-fetches when the compareConfig changes', async () => {
    useModeStore.setState({ mode: 'compare' });
    useCompareConfigStore.setState({
      datasetId: 'ds1',
      config: {
        datasetId: 'ds1',
        dateColumn: 'd',
        granularity: 'monthly',
        periodA: { year: 2024, sub: 1 },
        periodB: { year: 2024, sub: 2 },
        updatedAt: 0,
      },
    });
    executeCompareQuery.mockResolvedValue(makeResult('compare-A'));

    const { result } = renderHook(() => useQueryResult(baseSpec, 10));
    await advance(10);
    expect(executeCompareQuery).toHaveBeenCalledTimes(1);

    executeCompareQuery.mockResolvedValue(makeResult('compare-B'));
    act(() => {
      useCompareConfigStore.setState({
        datasetId: 'ds1',
        config: {
          datasetId: 'ds1',
          dateColumn: 'd',
          granularity: 'monthly',
          periodA: { year: 2025, sub: 1 },
          periodB: { year: 2025, sub: 2 },
          updatedAt: 1,
        },
      });
    });
    await advance(10);
    expect(executeCompareQuery).toHaveBeenCalledTimes(2);
    // dispatchKey for compare mode embeds the period selection, so a
    // config change with different periods must produce a different
    // specHash even though the underlying QuerySpec hash is identical.
    expect(result.current.data?.specHash).toMatch(/^compare:/);
    expect(result.current.data?.specHash).toContain('2025-1|2025-2');
  });

  it('reload() invalidates the worker cache and re-fetches', async () => {
    executeQuery.mockResolvedValueOnce(makeResult('hash-A'));
    const { result } = renderHook(() => useQueryResult(baseSpec, 10));
    await advance(10);
    expect(executeQuery).toHaveBeenCalledTimes(1);

    executeQuery.mockResolvedValueOnce(makeResult('hash-A-2'));
    act(() => result.current.reload());
    expect(invalidateCache).toHaveBeenCalledWith('ds1');

    await advance(10);
    expect(executeQuery).toHaveBeenCalledTimes(2);
  });

  it('re-runs the query when the worker generation bumps (crash recovery)', async () => {
    executeQuery.mockResolvedValueOnce(makeResult('hash-A'));
    const { result: _result } = renderHook(() => useQueryResult(baseSpec, 10));
    await advance(10);
    expect(executeQuery).toHaveBeenCalledTimes(1);

    executeQuery.mockResolvedValueOnce(makeResult('hash-A-after-respawn'));
    act(() => {
      generation = 1;
      for (const l of generationListeners) l(generation);
    });
    await advance(10);
    expect(executeQuery).toHaveBeenCalledTimes(2);
  });

  it('surfaces a worker rejection as an error message and clears loading', async () => {
    executeQuery.mockRejectedValueOnce(new Error('boom'));
    const { result } = renderHook(() => useQueryResult(baseSpec, 10));
    await advance(10);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.error).toBe('boom');
    expect(result.current.data).toBeNull();
  });

  it('cleans up the debounce timer when the spec changes mid-debounce', async () => {
    executeQuery.mockResolvedValue(makeResult('hash-B'));
    const { rerender } = renderHook(
      ({ spec }: { spec: QuerySpec }) => useQueryResult(spec, 100),
      { initialProps: { spec: baseSpec } },
    );
    rerender({ spec: { ...baseSpec, groupBy: ['region'] } });
    await advance(100);
    expect(executeQuery).toHaveBeenCalledTimes(1);
    expect(executeQuery).toHaveBeenLastCalledWith({
      ...baseSpec,
      groupBy: ['region'],
    });
  });
});
