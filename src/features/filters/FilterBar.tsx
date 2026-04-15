import { useCallback, useRef, useState } from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import type { ColumnMeta } from '@/types/dataset';
import type { FilterOperator } from '@/types/query';
import { FilterChip } from './FilterChip';
import { ByColumnFilter } from './ByColumnFilter';
import { ByDateFilter } from './ByDateFilter';

const TEXT_OPS: { value: FilterOperator; label: string }[] = [
  { value: 'eq', label: '=' },
  { value: 'neq', label: '≠' },
  { value: 'contains', label: 'contains' },
  { value: 'not_contains', label: '!contains' },
  { value: 'is_null', label: 'is empty' },
  { value: 'is_not_null', label: 'is not empty' },
];

const NUMERIC_OPS: { value: FilterOperator; label: string }[] = [
  { value: 'eq', label: '=' },
  { value: 'neq', label: '≠' },
  { value: 'gt', label: '>' },
  { value: 'gte', label: '≥' },
  { value: 'lt', label: '<' },
  { value: 'lte', label: '≤' },
  { value: 'between', label: 'between' },
  { value: 'is_null', label: 'is empty' },
  { value: 'is_not_null', label: 'is not empty' },
];

const DATE_OPS: { value: FilterOperator; label: string }[] = [
  { value: 'eq', label: '=' },
  { value: 'neq', label: '≠' },
  { value: 'gt', label: 'after' },
  { value: 'gte', label: 'on or after' },
  { value: 'lt', label: 'before' },
  { value: 'lte', label: 'on or before' },
  { value: 'between', label: 'between' },
  { value: 'is_null', label: 'is empty' },
  { value: 'is_not_null', label: 'is not empty' },
];

const NULLARY_OPS = new Set<FilterOperator>(['is_null', 'is_not_null']);

/** Determine if a SQL type is date-like. */
function isDateType(sqlType: string): boolean {
  const u = sqlType.toUpperCase();
  return u === 'DATE' || u.includes('TIMESTAMP');
}

/** Determine if a SQL type is numeric. */
function isNumericType(sqlType: string): boolean {
  const u = sqlType.toUpperCase();
  return ['DOUBLE', 'BIGINT', 'INTEGER', 'FLOAT', 'DECIMAL', 'REAL', 'SMALLINT', 'TINYINT', 'HUGEINT']
    .some((t) => u.includes(t));
}

/** Return the operator list appropriate for a SQL type. */
function opsForType(sqlType: string): { value: FilterOperator; label: string }[] {
  if (isDateType(sqlType)) return DATE_OPS;
  if (isNumericType(sqlType)) return NUMERIC_OPS;
  return TEXT_OPS;
}

/** Parse a raw filter-input string into the correct JS value. */
function parseValue(raw: string, meta: ColumnMeta | undefined): string | number {
  if (meta && isNumericType(meta.sqlType)) {
    const n = Number(raw);
    return isNaN(n) ? raw : n;
  }
  return raw; // dates stay as ISO strings, text stays as-is
}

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
  const [filterValue2, setFilterValue2] = useState('');
  const popoverRef = useRef<HTMLDivElement>(null);

  const selectedColMeta = columns.find((c) => c.name === selectedCol);
  const colSqlType = selectedColMeta?.sqlType ?? 'VARCHAR';
  const ops = opsForType(colSqlType);
  const isBetween = selectedOp === 'between';
  const inputType = isDateType(colSqlType) ? 'date' : isNumericType(colSqlType) ? 'number' : 'text';

  const handleAdd = useCallback(() => {
    if (!selectedCol) return;

    if (NULLARY_OPS.has(selectedOp)) {
      addFilter({ column: selectedCol, operator: selectedOp, value: null, source: 'manual' });
      setFilterValue('');
      setFilterValue2('');
      setShowAdd(false);
      return;
    }

    if (selectedOp === 'between') {
      if (!filterValue.trim() || !filterValue2.trim()) return;
      addFilter({
        column: selectedCol,
        operator: 'between',
        value: [parseValue(filterValue, selectedColMeta), parseValue(filterValue2, selectedColMeta)],
        source: 'manual',
      });
    } else {
      if (filterValue.trim() === '') return;
      addFilter({
        column: selectedCol,
        operator: selectedOp,
        value: parseValue(filterValue, selectedColMeta),
        source: 'manual',
      });
    }

    setFilterValue('');
    setFilterValue2('');
    setShowAdd(false);
  }, [selectedCol, selectedOp, filterValue, filterValue2, selectedColMeta, addFilter]);

  /** Reset operator + values when the user picks a different column. */
  const handleColChange = useCallback((name: string) => {
    setSelectedCol(name);
    setSelectedOp('eq');
    setFilterValue('');
    setFilterValue2('');
  }, []);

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

      {/* Multi-select distinct-value filter (text columns) */}
      <ByColumnFilter />

      {/* From/To range filter (date columns) */}
      <ByDateFilter />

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
            className="absolute left-0 top-full mt-1 z-50 p-3 rounded-lg shadow-lg flex flex-col gap-2 min-w-[280px]"
            style={{ background: 'var(--color-bg)', border: '1px solid var(--color-border)' }}
          >
            {/* Column selector — shows SQL type hint */}
            <select
              value={selectedCol}
              onChange={(e) => handleColChange(e.target.value)}
              className="text-xs p-1 rounded"
              style={{ border: '1px solid var(--color-border)' }}
            >
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.sqlType})
                </option>
              ))}
            </select>

            {/* Operator selector — type-aware */}
            <select
              value={selectedOp}
              onChange={(e) => setSelectedOp(e.target.value as FilterOperator)}
              className="text-xs p-1 rounded"
              style={{ border: '1px solid var(--color-border)' }}
            >
              {ops.map((op) => (
                <option key={op.value} value={op.value}>
                  {op.label}
                </option>
              ))}
            </select>

            {/* Value input(s) — type-aware with between support */}
            {!NULLARY_OPS.has(selectedOp) && (
              <div className="flex flex-col gap-1">
                <input
                  type={inputType}
                  value={filterValue}
                  onChange={(e) => setFilterValue(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter' && !isBetween) handleAdd(); }}
                  placeholder={isBetween ? 'From…' : 'Value…'}
                  className="text-xs p-1 rounded"
                  style={{ border: '1px solid var(--color-border)' }}
                  autoFocus
                />
                {isBetween && (
                  <input
                    type={inputType}
                    value={filterValue2}
                    onChange={(e) => setFilterValue2(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleAdd(); }}
                    placeholder="To…"
                    className="text-xs p-1 rounded"
                    style={{ border: '1px solid var(--color-border)' }}
                  />
                )}
              </div>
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
