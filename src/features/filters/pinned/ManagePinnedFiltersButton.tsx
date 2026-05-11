import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useDatasetStore } from '@/store/dataset-store';
import { useUiStore } from '@/store/ui-store';
import { usePinnedFiltersStore } from '@/store/pinned-filters-store';
import { ManagePinnedFiltersModal } from './ManagePinnedFiltersModal';

/**
 * Sidebar entry point that opens {@link ManagePinnedFiltersModal}. Reads the
 * active dataset's columns and current pinned list from the stores so it can
 * be dropped anywhere without prop drilling.
 */
export function ManagePinnedFiltersButton(): JSX.Element | null {
  const { t } = useTranslation();
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const pinnedCols = usePinnedFiltersStore((s) => s.columns);
  const open = useUiStore((s) => s.activeModal === 'pinned-filters');
  const setActiveModal = useUiStore((s) => s.setActiveModal);

  const columns = useMemo(
    () => (activeId ? datasets.get(activeId)?.columns ?? [] : []),
    [activeId, datasets],
  );

  if (!activeId) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setActiveModal('pinned-filters')}
        className="text-xs px-3 py-2 rounded hover:opacity-80 text-left"
        style={{
          color: 'var(--color-accent)',
          border: '1px dashed var(--color-accent)',
        }}
      >
        {t('sidebar.button.managePinnedFilters')}
      </button>
      {open && (
        <ManagePinnedFiltersModal
          columns={columns}
          pinned={pinnedCols}
          onClose={() => setActiveModal(null)}
        />
      )}
    </>
  );
}
