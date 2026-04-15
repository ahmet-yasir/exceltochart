import { useEffect, useMemo, useState } from 'react';
import { useDatasetStore } from '@/store/dataset-store';
import {
  draftsEqual,
  initialDrafts,
  isEmptyDraft,
  usePinnedFiltersStore,
  type SlotDraft,
} from '@/store/pinned-filters-store';
import type { ColumnMeta } from '@/types/dataset';
import type { FilterExpression } from '@/types/query';
import { kindOf } from '../column-types';
import { TextSlot } from './TextSlot';
import { DateSlot } from './DateSlot';
import { NumericSlot } from './NumericSlot';
import { ManagePinnedFiltersModal } from './ManagePinnedFiltersModal';

/**
 * Horizontal row of pinned filter slots, one per user-selected column, plus a
 * batched Apply / Reset pair and a "Manage" entry point. Every slot writes
 * its local edits into a per-column draft; nothing hits the global filters
 * list until the user clicks Apply.
 */
export function PinnedFilterBar(): JSX.Element | null {
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const filters = useDatasetStore((s) => s.filters);
  const addFilter = useDatasetStore((s) => s.addFilter);
  const removeFilter = useDatasetStore((s) => s.removeFilter);

  const pinnedCols = usePinnedFiltersStore((s) => s.columns);
  const drafts = usePinnedFiltersStore((s) => s.drafts);
  const pinnedDatasetId = usePinnedFiltersStore((s) => s.datasetId);
  const loadForDataset = usePinnedFiltersStore((s) => s.loadForDataset);
  const resetDrafts = usePinnedFiltersStore((s) => s.resetDrafts);
  const clear = usePinnedFiltersStore((s) => s.clear);

  const [manageOpen, setManageOpen] = useState(false);

  const columns: ColumnMeta[] = useMemo(
    () => (activeId ? datasets.get(activeId)?.columns ?? [] : []),
    [activeId, datasets],
  );

  const columnMetaByName = useMemo(() => {
    const m = new Map<string, ColumnMeta>();
    for (const c of columns) m.set(c.name, c);
    return m;
  }, [columns]);

  // Hydrate pinned columns from IndexedDB whenever the active dataset
  // changes. `filters` is NOT a dep — we seed drafts once per dataset.
  useEffect(() => {
    if (!activeId) {
      clear();
      return;
    }
    if (pinnedDatasetId === activeId) return;
    void loadForDataset(activeId, initialDrafts(filters, []));
  }, [activeId, pinnedDatasetId, loadForDataset, clear, filters]);

  // Seed missing draft entries when the pinned column list grows. We do
  // NOT overwrite existing drafts — that would clobber in-flight edits.
  useEffect(() => {
    for (const col of pinnedCols) {
      if (drafts[col] === undefined) {
        const seed: SlotDraft | null = readCommittedManualFilter(filters, col);
        usePinnedFiltersStore.getState().setDraft(col, seed);
      }
    }
  }, [pinnedCols, drafts, filters]);

  if (!activeId) return null;

  // Dirty = any pinned slot whose draft differs from its committed filter.
  const dirtyColumns = pinnedCols.filter((col) => {
    const committed = readCommittedManualFilter(filters, col);
    return !draftsEqual(drafts[col] ?? null, committed);
  });
  const isDirty = dirtyColumns.length > 0;

  function handleApply(): void {
    for (const col of dirtyColumns) {
      const committed = readCommittedManualFilter(filters, col);
      const next = drafts[col] ?? null;
      if (committed) removeFilter(col, committed.value);
      if (!isEmptyDraft(next) && next) {
        const expr: FilterExpression = {
          column: col,
          operator: next.operator,
          value: next.value,
          source: 'manual',
        };
        addFilter(expr);
      }
    }
  }

  function handleReset(): void {
    resetDrafts(initialDrafts(filters, pinnedCols));
  }

  return (
    <>
      <div
        className="flex flex-wrap items-start gap-2 px-3 py-2 rounded-lg"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
        }}
      >
        {pinnedCols.length === 0 && (
          <span
            className="text-xs self-center"
            style={{ color: 'var(--color-muted)' }}
          >
            Kalıcı filtre yok. Başlamak için{' '}
            <button
              type="button"
              onClick={() => setManageOpen(true)}
              className="underline hover:opacity-80"
              style={{ color: 'var(--color-accent)' }}
            >
              sütun seçin
            </button>
            .
          </span>
        )}

        {pinnedCols.map((col) => {
          const meta = columnMetaByName.get(col);
          if (!meta) return null;
          const kind = kindOf(meta.sqlType);
          return (
            <div key={col} className="flex flex-col gap-1 min-w-[180px]">
              <span
                className="text-[11px] font-medium truncate"
                style={{ color: 'var(--color-fg)' }}
                title={col}
              >
                {col}
              </span>
              {kind === 'text' && (
                <TextSlot datasetId={activeId} column={col} />
              )}
              {kind === 'date' && <DateSlot column={col} />}
              {kind === 'numeric' && (
                <NumericSlot column={col} sqlType={meta.sqlType} />
              )}
            </div>
          );
        })}

        <div className="ml-auto flex items-end gap-2">
          <button
            type="button"
            onClick={handleApply}
            disabled={!isDirty}
            className="text-xs px-3 py-1 rounded text-white disabled:opacity-40"
            style={{ background: 'var(--color-accent)' }}
          >
            Uygula
            {isDirty && ` (${dirtyColumns.length})`}
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={!isDirty}
            className="text-xs px-3 py-1 rounded disabled:opacity-40"
            style={{
              border: '1px solid var(--color-border)',
              color: 'var(--color-muted)',
            }}
          >
            Sıfırla
          </button>
          <button
            type="button"
            onClick={() => setManageOpen(true)}
            className="text-xs px-3 py-1 rounded hover:opacity-80"
            style={{
              border: '1px dashed var(--color-accent)',
              color: 'var(--color-accent)',
            }}
          >
            Sütunları yönet
          </button>
        </div>
      </div>

      {manageOpen && (
        <ManagePinnedFiltersModal
          columns={columns}
          pinned={pinnedCols}
          onClose={() => setManageOpen(false)}
        />
      )}
    </>
  );
}

/** Committed manual filter for a column, or null if none. */
function readCommittedManualFilter(
  filters: readonly FilterExpression[],
  column: string,
): SlotDraft | null {
  const f = filters.find(
    (x) => x.column === column && x.source !== 'drilldown',
  );
  if (!f) return null;
  return { operator: f.operator, value: f.value };
}
