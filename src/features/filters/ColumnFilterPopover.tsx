import { useEffect, useState } from 'react';
import { getQueryWorker } from '@/engine/worker-client';
import type { DistinctValueEntry } from '@/types/query';

type Props = {
  datasetId: string;
  column: string;
  initialSelection?: readonly string[];
  onApply: (values: string[]) => void;
  onCancel: () => void;
};

const SEARCH_DEBOUNCE_MS = 200;
const VALUE_LIMIT = 200;

/**
 * Excel-style per-column filter popover: search + scrollable checkbox list
 * with frequency badges. Values come from the worker `distinctValues` RPC;
 * selection emits a single `in` filter via `onApply`.
 */
export function ColumnFilterPopover({
  datasetId,
  column,
  initialSelection,
  onApply,
  onCancel,
}: Props): JSX.Element {
  const [rawSearch, setRawSearch] = useState('');
  const [search, setSearch] = useState('');
  const [values, setValues] = useState<DistinctValueEntry[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(initialSelection ?? []),
  );

  useEffect(() => {
    const handle = window.setTimeout(() => setSearch(rawSearch), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(handle);
  }, [rawSearch]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const api = getQueryWorker();
    api
      .distinctValues({
        source: datasetId,
        column,
        ...(search ? { search } : {}),
        limit: VALUE_LIMIT,
      })
      .then((res) => {
        if (cancelled) return;
        setValues(res.values);
        setHasMore(res.hasMore);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : String(err));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [datasetId, column, search]);

  function toggle(v: string): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return next;
    });
  }

  function selectAllVisible(): void {
    setSelected((prev) => {
      const next = new Set(prev);
      for (const v of values) next.add(v.value);
      return next;
    });
  }

  function clearAll(): void {
    setSelected(new Set());
  }

  return (
    <div
      className="absolute left-0 top-full mt-1 z-50 p-3 rounded-lg shadow-lg flex flex-col gap-2 min-w-[280px] max-w-[320px]"
      style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)' }}
    >
      <div className="text-xs font-semibold" style={{ color: 'var(--color-fg)' }}>
        {column}
      </div>

      <input
        type="text"
        value={rawSearch}
        onChange={(e) => setRawSearch(e.target.value)}
        placeholder="Search…"
        className="text-xs p-1 rounded"
        style={{ border: '1px solid var(--color-border)' }}
        autoFocus
      />

      <div className="flex gap-2 text-xs">
        <button
          type="button"
          onClick={selectAllVisible}
          className="hover:opacity-80"
          style={{ color: 'var(--color-accent)' }}
        >
          Select all
        </button>
        <span style={{ color: 'var(--color-muted)' }}>·</span>
        <button
          type="button"
          onClick={clearAll}
          className="hover:opacity-80"
          style={{ color: 'var(--color-accent)' }}
        >
          Clear
        </button>
        <span className="ml-auto" style={{ color: 'var(--color-muted)' }}>
          {selected.size} selected
        </span>
      </div>

      <div
        className="flex flex-col gap-0.5 overflow-auto max-h-[240px] min-h-[80px] pr-1"
        style={{ border: '1px solid var(--color-border)', borderRadius: 4 }}
      >
        {loading && (
          <div className="text-xs p-2" style={{ color: 'var(--color-muted)' }}>
            Loading…
          </div>
        )}
        {!loading && error && (
          <div className="text-xs p-2" style={{ color: 'var(--color-danger)' }}>
            {error}
          </div>
        )}
        {!loading && !error && values.length === 0 && (
          <div className="text-xs p-2" style={{ color: 'var(--color-muted)' }}>
            No matches.
          </div>
        )}
        {!loading && !error &&
          values.map((v) => (
            <label
              key={v.value}
              className="flex items-center gap-2 px-2 py-0.5 text-xs cursor-pointer hover:opacity-80"
              style={{ color: 'var(--color-fg)' }}
            >
              <input
                type="checkbox"
                checked={selected.has(v.value)}
                onChange={() => toggle(v.value)}
              />
              <span className="truncate flex-1" title={v.value}>
                {v.value}
              </span>
              <span
                className="flex-shrink-0 text-[10px] tabular-nums"
                style={{ color: 'var(--color-muted)' }}
              >
                {v.count.toLocaleString()}
              </span>
            </label>
          ))}
        {!loading && !error && hasMore && (
          <div
            className="text-[10px] px-2 py-1"
            style={{ color: 'var(--color-muted)' }}
          >
            … and more. Refine your search.
          </div>
        )}
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => onApply([...selected])}
          disabled={selected.size === 0}
          className="text-xs px-2 py-1 rounded text-white disabled:opacity-50"
          style={{ background: 'var(--color-accent)' }}
        >
          Apply
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="text-xs px-2 py-1 rounded"
          style={{ color: 'var(--color-muted)' }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
