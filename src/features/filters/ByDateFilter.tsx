import { useMemo, useState } from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import type { ColumnMeta } from '@/types/dataset';
import type { FilterExpression } from '@/types/query';

type Mode =
  | { kind: 'closed' }
  | { kind: 'picker' }
  | { kind: 'popover'; column: string; from: string; to: string };

const CHIP_SOURCE = 'manual' as const;

function isDateType(sqlType: string): boolean {
  const u = sqlType.toUpperCase();
  return u === 'DATE' || u.includes('TIMESTAMP');
}

/**
 * Button + two-phase popover for picking a DATE/TIMESTAMP column and a
 * From/To range. Emits a single `between` filter — mirrors the VARCHAR
 * multi-select flow in {@link ByColumnFilter}.
 */
export function ByDateFilter(): JSX.Element | null {
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const filters = useDatasetStore((s) => s.filters);
  const addFilter = useDatasetStore((s) => s.addFilter);
  const removeFilter = useDatasetStore((s) => s.removeFilter);

  const [mode, setMode] = useState<Mode>({ kind: 'closed' });
  const [pickerSearch, setPickerSearch] = useState('');

  const columns: ColumnMeta[] = useMemo(
    () => (activeId ? datasets.get(activeId)?.columns ?? [] : []),
    [activeId, datasets],
  );

  const dateCols = useMemo(
    () => columns.filter((c) => isDateType(c.sqlType)),
    [columns],
  );

  const filteredCols = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return dateCols;
    return dateCols.filter((c) => c.name.toLowerCase().includes(q));
  }, [dateCols, pickerSearch]);

  if (!activeId || dateCols.length === 0) return null;

  function openPicker(): void {
    setPickerSearch('');
    setMode({ kind: 'picker' });
  }

  function close(): void {
    setMode({ kind: 'closed' });
  }

  function handleColumnSelect(column: string): void {
    const [from, to] = initialRangeFor(filters, column);
    setMode({ kind: 'popover', column, from, to });
  }

  function handleApply(): void {
    if (mode.kind !== 'popover') return;
    const { column, from, to } = mode;

    // Replace any existing manual `between` filter on this column so
    // editing the same column updates the chip instead of stacking.
    const existing = filters.find(
      (f) =>
        f.column === column &&
        f.operator === 'between' &&
        f.source !== 'drilldown',
    );
    if (existing) removeFilter(column, existing.value);

    if (!from || !to) {
      close();
      return;
    }

    const next: FilterExpression = {
      column,
      operator: 'between',
      value: [from, to],
      source: CHIP_SOURCE,
    };
    addFilter(next);
    close();
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={openPicker}
        className="text-xs px-2 py-0.5 rounded hover:opacity-80"
        style={{
          color: 'var(--color-accent)',
          border: '1px dashed var(--color-accent)',
        }}
      >
        + By date
      </button>

      {mode.kind === 'picker' && (
        <div
          className="absolute left-0 top-full mt-1 z-50 p-2 rounded-lg shadow-lg flex flex-col gap-2 min-w-[240px]"
          style={{
            background: 'var(--color-bg)',
            border: '1px solid var(--color-border)',
          }}
        >
          <input
            type="text"
            value={pickerSearch}
            onChange={(e) => setPickerSearch(e.target.value)}
            placeholder="Search column…"
            className="text-xs p-1 rounded"
            style={{ border: '1px solid var(--color-border)' }}
            autoFocus
          />
          <div className="flex flex-col gap-0.5 overflow-auto max-h-[240px]">
            {filteredCols.length === 0 && (
              <div
                className="text-xs p-2"
                style={{ color: 'var(--color-muted)' }}
              >
                No date columns available.
              </div>
            )}
            {filteredCols.map((c) => (
              <button
                key={c.name}
                type="button"
                onClick={() => handleColumnSelect(c.name)}
                className="text-xs px-2 py-1 text-left rounded hover:opacity-80"
                style={{ color: 'var(--color-fg)' }}
              >
                {c.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={close}
            className="text-xs px-2 py-1 rounded self-start"
            style={{ color: 'var(--color-muted)' }}
          >
            Cancel
          </button>
        </div>
      )}

      {mode.kind === 'popover' && (
        <div
          className="absolute left-0 top-full mt-1 z-50 p-3 rounded-lg shadow-lg flex flex-col gap-2 min-w-[240px]"
          style={{
            background: 'var(--color-bg)',
            border: '1px solid var(--color-border)',
          }}
        >
          <div
            className="text-xs font-medium"
            style={{ color: 'var(--color-fg)' }}
          >
            {mode.column}
          </div>
          <label
            className="text-xs flex flex-col gap-0.5"
            style={{ color: 'var(--color-muted)' }}
          >
            From
            <input
              type="date"
              value={mode.from}
              onChange={(e) =>
                setMode({ ...mode, from: e.target.value })
              }
              className="text-xs p-1 rounded"
              style={{
                border: '1px solid var(--color-border)',
                color: 'var(--color-fg)',
              }}
              autoFocus
            />
          </label>
          <label
            className="text-xs flex flex-col gap-0.5"
            style={{ color: 'var(--color-muted)' }}
          >
            To
            <input
              type="date"
              value={mode.to}
              onChange={(e) => setMode({ ...mode, to: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleApply();
              }}
              className="text-xs p-1 rounded"
              style={{
                border: '1px solid var(--color-border)',
                color: 'var(--color-fg)',
              }}
            />
          </label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleApply}
              disabled={!mode.from || !mode.to}
              className="text-xs px-2 py-1 rounded text-white disabled:opacity-50"
              style={{ background: 'var(--color-accent)' }}
            >
              Apply
            </button>
            <button
              type="button"
              onClick={close}
              className="text-xs px-2 py-1 rounded"
              style={{ color: 'var(--color-muted)' }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * When re-opening the popover for a column that already has a manual
 * `between` filter, pre-fill the From/To inputs from its value tuple.
 */
function initialRangeFor(
  filters: readonly FilterExpression[],
  column: string,
): [string, string] {
  const existing = filters.find(
    (f) =>
      f.column === column &&
      f.operator === 'between' &&
      f.source !== 'drilldown',
  );
  if (!existing) return ['', ''];
  const raw = existing.value as Array<string | number>;
  return [String(raw[0] ?? ''), String(raw[1] ?? '')];
}
