import { useEffect, useRef, useState } from 'react';
import { getQueryWorker } from '@/engine/worker-client';
import type { WorkerMetrics } from '@/workers/query.worker';

/**
 * Dev-only diagnostics overlay (D-029). Hidden by default; opt in by
 * appending `?dev=1` to the URL or running a dev build (`import.meta.env.DEV`).
 *
 * Surfaces:
 *  - FPS, smoothed over the last second of rAF ticks
 *  - Last query duration + p95 across the worker's recent 30-query window
 *  - Cache hit rate (hits / (hits + misses))
 *  - JS heap usage when `performance.memory` is available (Chrome only)
 */

type HeapInfo = { usedJSHeapSize?: number };

function isDevEnabled(): boolean {
  if (import.meta.env.DEV) return true;
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).has('dev');
}

function fmtBytes(n: number): string {
  return n >= 1024 * 1024
    ? `${(n / (1024 * 1024)).toFixed(1)} MB`
    : `${(n / 1024).toFixed(0)} KB`;
}

function p95(arr: number[]): number {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95));
  return sorted[idx]!;
}

export function DevPanel(): JSX.Element | null {
  const enabled = useRef(isDevEnabled()).current;
  const [fps, setFps] = useState<number>(60);
  const [metrics, setMetrics] = useState<WorkerMetrics | null>(null);
  const [heap, setHeap] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    let frames = 0;
    let last = performance.now();
    const tick = (): void => {
      frames++;
      const now = performance.now();
      if (now - last >= 1000) {
        setFps(Math.round((frames * 1000) / (now - last)));
        frames = 0;
        last = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return (): void => cancelAnimationFrame(frame);
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    const tick = async (): Promise<void> => {
      try {
        const m = await getQueryWorker().getMetrics();
        setMetrics(m);
      } catch {
        // Worker may be respawning — skip this tick silently.
      }
      const heapInfo = (performance as Performance & { memory?: HeapInfo })
        .memory;
      if (heapInfo?.usedJSHeapSize) setHeap(heapInfo.usedJSHeapSize);
    };
    void tick();
    const id = setInterval(() => void tick(), 1500);
    return (): void => clearInterval(id);
  }, [enabled]);

  if (!enabled) return null;

  const lastDuration = metrics?.durations.at(-1) ?? 0;
  const p95Duration = metrics ? p95(metrics.durations) : 0;
  const total = (metrics?.hits ?? 0) + (metrics?.misses ?? 0);
  const hitRate = total > 0 ? Math.round(((metrics?.hits ?? 0) / total) * 100) : 0;

  return (
    <div
      role="complementary"
      aria-label="Dev diagnostics"
      className="fixed top-2 right-2 z-[400] rounded shadow-lg text-[11px] font-mono px-2 py-1.5 leading-tight"
      style={{
        background: 'rgba(0, 0, 0, 0.78)',
        color: '#e5e7eb',
        minWidth: '180px',
      }}
    >
      <div className="flex justify-between gap-3">
        <span>FPS</span>
        <span style={{ color: fps >= 55 ? '#22c55e' : fps >= 30 ? '#eab308' : '#ef4444' }}>
          {fps}
        </span>
      </div>
      <div className="flex justify-between gap-3">
        <span>Last query</span>
        <span>{lastDuration} ms</span>
      </div>
      <div className="flex justify-between gap-3">
        <span>p95 (30)</span>
        <span>{p95Duration} ms</span>
      </div>
      <div className="flex justify-between gap-3">
        <span>Cache</span>
        <span>
          {hitRate}% · {metrics?.cacheSize ?? 0}
        </span>
      </div>
      <div className="flex justify-between gap-3">
        <span>Heap</span>
        <span>{heap == null ? '—' : fmtBytes(heap)}</span>
      </div>
    </div>
  );
}
