import { useCallback, useRef, useState } from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import type { ColumnMeta } from '@/types/dataset';
import type { FilterOperator } from '@/types/query';
import { FilterChip } from './FilterChip';
import {
  isDateType,
  isNumericType,
  NULLARY_OPS,
  opsForType,
  parseValue,
} from './column-types';
import { PinnedFilterBar } from './pinned/PinnedFilterBar';

export function FilterBar(): JSX.Element | null {
  const filters = useDatasetStore((s) => s.filters);
  const drilldownHistory = useDatasetStore((s) => s.drilldownHistory);
  const addFilter = useDatasetStore((s) => s.addFilter);
  const removeFilter = useDatasetStore((s) => s.removeFilter);
  const clearFilters = useDatasetStore((s) => s.clearFilters);
  const undoDrilldown = useDatasetStore((s) => s.undoDrilldown);
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const columns: ColumnMeta[] = activeId
    ? datasets.get(activeId)?.columns ?? []
    : [];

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
  const inputType = isDateType(colSqlType)
    ? 'date'
    : isNumericType(colSqlType)
      ? 'number'
      : 'text';

  const handleAdd = useCallback(() => {
    if (!selectedCol) return;

    if (NULLARY_OPS.has(selectedOp)) {
      addFilter({
        column: selectedCol,
        operator: selectedOp,
        value: null,
        source: 'manual',
      });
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
        value: [
          parseValue(filterValue, colSqlType),
          parseValue(filterValue2, colSqlType),
        ],
        source: 'manual',
      });
    } else {
      if (filterValue.trim() === '') return;
      addFilter({
        column: selectedCol,
        operator: selectedOp,
        value: parseValue(filterValue, colSqlType),
        source: 'manual',
      });
    }

    setFilterValue('');
    setFilterValue2('');
    setShowAdd(false);
  }, [
    selectedCol,
    selectedOp,
    filterValue,
    filterValue2,
    colSqlType,
    addFilter,
  ]);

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
    <div className="flex flex-col gap-2">
      {/* Row 1: persistent per-column filter slots */}
      <PinnedFilterBar />

      {/* Row 2: drill-down chips + ad-hoc "+ Filter" popover */}
      <div
        className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg min-h-[40px]"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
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
          <span
            className="text-xs"
            style={{ color: 'var(--color-muted)' }}
          >
            Aktif filtre yok — grafik öğesine tıklayarak inceleyin ya da
            manuel ekleyin.
          </span>
        )}

        {/* Add ad-hoc filter button + popover */}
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
            style={{
              color: 'var(--color-accent)',
              border: '1px dashed var(--color-accent)',
            }}
          >
            + Filtre
          </button>

          {showAdd && (
            <div
              ref={popoverRef}
              className="absolute left-0 top-full mt-1 z-50 p-3 rounded-lg shadow-lg flex flex-col gap-2 min-w-[280px]"
              style={{
                background: 'var(--color-bg)',
                border: '1px solid var(--color-border)',
              }}
            >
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

              <select
                value={selectedOp}
                onChange={(e) =>
                  setSelectedOp(e.target.value as FilterOperator)
                }
                className="text-xs p-1 rounded"
                style={{ border: '1px solid var(--color-border)' }}
              >
                {ops.map((op) => (
                  <option key={op.value} value={op.value}>
                    {op.label}
                  </option>
                ))}
              </select>

              {!NULLARY_OPS.has(selectedOp) && (
                <div className="flex flex-col gap-1">
                  <input
                    type={inputType}
                    value={filterValue}
                    onChange={(e) => setFilterValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !isBetween) handleAdd();
                    }}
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
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleAdd();
                      }}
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
                  Uygula
                </button>
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="text-xs px-2 py-1 rounded"
                  style={{ color: 'var(--color-muted)' }}
                >
                  Vazgeç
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
            Tümünü temizle
          </button>
        )}
      </div>
    </div>
  );
}
