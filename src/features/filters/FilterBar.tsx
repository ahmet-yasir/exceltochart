import { useCallback, useRef, useState } from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import type { FilterOperator } from '@/types/query';
import { FilterChip } from './FilterChip';

const TEXT_OPS: { value: FilterOperator; label: string }[] = [
  { value: 'eq', label: '=' },
  { value: 'neq', label: '!=' },
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: '!contains' },
  { value: 'is_null', label: 'is empty' },
  { value: 'is_not_null', label: 'is not empty' },
];

const NUMERIC_OPS: { value: FilterOperator; label: string }[] = [
  { value: 'eq', label: '=' },
  { value: 'neq', label: '!=' },
  { value: 'gt', label: '>' },
  { value: 'gte', label: '>=' },
  { value: 'lt', label: '<' },
  { value: 'lte', label: '<=' },
];

const NULLARY_OPS = new Set<FilterOperator>(['is_null', 'is_not_null']);

export function FilterBar(): JSX.Element | null {
  const filters = useDatasetStore((s) => s.filters);
  const drilldownHistory = useDatasetStore((s) => s.drilldownHistory);
  const addFilter = useDatasetStore((s) => s.addFilter);
  const removeFilter = useDatasetStore((s) => s.removeFilter);
  const clearFilters = useDatasetStore((s) => s.clearFilters);
  const undoDrilldown = useDatasetStore((s) => s.undoDrilldown);
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const columns = activeId ? datasets.get(activeId)?.columns ?? [] : [];

  const [showAdd, setShowAdd] = useState(false);
  const [selectedCol, setSelectedCol] = useState('');
  const [selectedOp, setSelectedOp] = useState<FilterOperator>('eq');
  const [filterValue, setFilterValue] = useState('');
  const popoverRef = useRef<HTMLDivElement>(null);

  const handleAdd = useCallback(() => {
    if (!selectedCol) return;
    if (!NULLARY_OPS.has(selectedOp) && filterValue.trim() === '') return;

    const numVal = Number(filterValue);
    const value = NULLARY_OPS.has(selectedOp)
      ? null
      : !isNaN(numVal) && filterValue.trim() !== ''
        ? numVal
        : filterValue;

    addFilter({
      column: selectedCol,
      operator: selectedOp,
      value,
      source: 'manual',
    });

    setFilterValue('');
    setShowAdd(false);
  }, [selectedCol, selectedOp, filterValue, addFilter]);

  if (!activeId) return null;

  const hasDrilldowns = filters.some((f) => f.source === 'drilldown');

  return (
    <div
      className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg min-h-[40px]"
      style={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
    >
      {/* Breadcrumb / undo for drill-down */}
      {drilldownHistory.length > 0 && (
        <button
          type="button"
          onClick={undoDrilldown}
          className="text-xs px-2 py-0.5 rounded hover:opacity-80"
          style={{ color: 'var(--color-accent)' }}
        >
          &larr; Undo drill-down
        </button>
      )}

      {/* Filter chips */}
      {filters.map((f, i) => (
        <FilterChip
          key={`${f.column}-${JSON.stringify(f.value)}-${i}`}
          filter={f}
          onRemove={() => removeFilter(f.column, f.value)}
        />
      ))}

      {/* Empty state */}
      {filters.length === 0 && (
        <span className="text-xs" style={{ color: 'var(--color-muted)' }}>
          No active filters — click a chart element to drill down, or add manually.
        </span>
      )}

      {/* Add filter button + popover */}
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            setShowAdd((v) => !v);
            if (!selectedCol && columns.length > 0) {
              setSelectedCol(columns[0]!.name);
            }
          }}
          className="text-xs px-2 py-0.5 rounded hover:opacity-80"
          style={{ color: 'var(--color-accent)', border: '1px dashed var(--color-accent)' }}
        >
          + Filter
        </button>

        {showAdd && (
          <div
            ref={popoverRef}
            className="absolute left-0 top-full mt-1 z-50 p-3 rounded-lg shadow-lg flex flex-col gap-2 min-w-[260px]"
            style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)' }}
          >
            <select
              value={selectedCol}
              onChange={(e) => setSelectedCol(e.target.value)}
              className="text-xs p-1 rounded"
              style={{ border: '1px solid var(--color-border)' }}
            >
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={selectedOp}
              onChange={(e) => setSelectedOp(e.target.value as FilterOperator)}
              className="text-xs p-1 rounded"
              style={{ border: '1px solid var(--color-border)' }}
            >
              {[...TEXT_OPS, ...NUMERIC_OPS.filter((o) => !TEXT_OPS.some((t) => t.value === o.value))].map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>

            {!NULLARY_OPS.has(selectedOp) && (
              <input
                type="text"
                value={filterValue}
                onChange={(e) => setFilterValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
                placeholder="Value…"
                className="text-xs p-1 rounded"
                style={{ border: '1px solid var(--color-border)' }}
                autoFocus
              />
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleAdd}
                className="text-xs px-2 py-1 rounded text-white"
                style={{ background: 'var(--color-accent)' }}
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="text-xs px-2 py-1 rounded"
                style={{ color: 'var(--color-muted)' }}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Clear all */}
      {(filters.length > 0 || hasDrilldowns) && (
        <button
          type="button"
          onClick={clearFilters}
          className="text-xs ml-auto px-2 py-0.5 rounded hover:opacity-80"
          style={{ color: 'var(--color-danger)' }}
        >
          Clear all
        </button>
      )}
    </div>
  );
}
