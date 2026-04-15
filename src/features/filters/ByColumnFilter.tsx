import { useMemo, useState } from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import type { ColumnMeta } from '@/types/dataset';
import type { FilterExpression } from '@/types/query';
import { ColumnFilterPopover } from './ColumnFilterPopover';

type Mode =
  | { kind: 'closed' }
  | { kind: 'picker' }
  | { kind: 'popover'; column: string };

const CHIP_SOURCE = 'manual' as const;

/**
 * Determine if a SQL type is a text-like column that benefits from the
 * distinct-value multi-select filter. Dates and numbers already have
 * typed operators in the main "+ Filter" popover.
 */
function isVarcharLike(sqlType: string): boolean {
  const u = sqlType.toUpperCase();
  return u.includes('VARCHAR') || u === 'TEXT' || u === 'STRING';
}

/**
 * Button + two-phase popover that lets the user pick a VARCHAR column and
 * then choose one or more distinct values. Emits a single `in` filter via
 * the dataset store.
 */
export function ByColumnFilter(): JSX.Element | null {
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

  const varcharCols = useMemo(
    () => columns.filter((c) => isVarcharLike(c.sqlType)),
    [columns],
  );

  const filteredCols = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return varcharCols;
    return varcharCols.filter((c) => c.name.toLowerCase().includes(q));
  }, [varcharCols, pickerSearch]);

  if (!activeId) return null;

  function openPicker(): void {
    setPickerSearch('');
    setMode({ kind: 'picker' });
  }

  function close(): void {
    setMode({ kind: 'closed' });
  }

  function handleColumnSelect(column: string): void {
    setMode({ kind: 'popover', column });
  }

  function handleApply(values: string[]): void {
    if (mode.kind !== 'popover') return;
    const col = mode.column;

    // Replace any existing manual `in` filter on this column so editing the
    // same column updates the chip instead of accumulating duplicates.
    const existing = filters.find(
      (f) => f.column === col && f.operator === 'in' && f.source !== 'drilldown',
    );
    if (existing) removeFilter(col, existing.value);

    if (values.length === 0) {
      close();
      return;
    }

    const next: FilterExpression = {
      column: col,
      operator: 'in',
      value: values,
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
        + By column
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
              <div className="text-xs p-2" style={{ color: 'var(--color-muted)' }}>
                No text columns available.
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
        <ColumnFilterPopover
          datasetId={activeId}
          column={mode.column}
          initialSelection={initialSelectionFor(filters, mode.column)}
          onApply={handleApply}
          onCancel={close}
        />
      )}
    </div>
  );
}

/**
 * When re-opening the popover for a column that already has a manual `in`
 * filter, pre-check the previously selected values.
 */
function initialSelectionFor(
  filters: readonly FilterExpression[],
  column: string,
): string[] {
  const existing = filters.find(
    (f) => f.column === column && f.operator === 'in' && f.source !== 'drilldown',
  );
  if (!existing) return [];
  const raw = existing.value as Array<string | number>;
  return raw.map((v) => String(v));
}
