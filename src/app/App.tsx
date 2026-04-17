import { useEffect, useMemo, useState } from 'react';
import { UploadButton } from '@/features/upload/UploadButton';
import { useDatasetStore } from '@/store/dataset-store';
import { useWidgetsStore } from '@/store/widgets-store';
import { FilterBar } from '@/features/filters/FilterBar';
import { DashboardGrid } from '@/features/dashboard/DashboardGrid';
import { QueryBuilderModal } from '@/features/query-builder/QueryBuilderModal';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { PrivacyIndicator } from '@/components/PrivacyIndicator';
import { PrivacyModal } from '@/components/PrivacyModal';
import { DataTable } from '@/widgets/DataTable';
import type { QuerySpec } from '@/types/query';
import type { WidgetConfig } from '@/types/widget';

/**
 * Dashboard shell: header, upload, filter bar, user-editable widget grid,
 * and a static preview table. Widgets come from the widgets store
 * (seeded on first dataset load, edited via the Query Builder).
 */
export function App(): JSX.Element {
  const status = useDatasetStore((s) => s.status);
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const filters = useDatasetStore((s) => s.filters);
  const activeEntry = activeId ? datasets.get(activeId) : undefined;

  const widgets = useWidgetsStore((s) => s.widgets);
  const widgetsDatasetId = useWidgetsStore((s) => s.datasetId);
  const loadForDataset = useWidgetsStore((s) => s.loadForDataset);
  const addWidget = useWidgetsStore((s) => s.addWidget);
  const removeWidget = useWidgetsStore((s) => s.removeWidget);
  const clearWidgets = useWidgetsStore((s) => s.clear);

  const [builderOpen, setBuilderOpen] = useState(false);

  // Load / seed widgets when the active dataset changes.
  useEffect(() => {
    if (!activeEntry) {
      clearWidgets();
      return;
    }
    if (widgetsDatasetId !== activeEntry.id) {
      void loadForDataset(activeEntry.id, activeEntry.columns);
    }
  }, [activeEntry, widgetsDatasetId, loadForDataset, clearWidgets]);

  // Static table preview (not user-managed in Step 5).
  const tableSpec = useMemo<QuerySpec | null>(() => {
    if (!activeEntry) return null;
    return {
      source: activeEntry.id,
      filters,
      groupBy: [],
      metrics: [],
      limit: 500,
    };
  }, [activeEntry, filters]);

  const handleRemoveWidget = (id: string): void => {
    void removeWidget(id);
  };

  const handleAddWidget = (cfg: WidgetConfig): void => {
    void addWidget(cfg);
  };

  return (
    <div
      className="min-h-screen max-w-7xl mx-auto px-4 py-4 sm:px-6"
      style={{ transition: 'var(--transition-colors)' }}
    >
      {/* Header bar */}
      <header className="flex items-center justify-between mb-5">
        <div>
          <h1
            className="text-xl font-semibold"
            style={{ color: 'var(--color-fg)' }}
          >
            exceltocharts
          </h1>
          <p className="text-xs" style={{ color: 'var(--color-muted)' }}>
            Privacy-first BI — your data never leaves this browser.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PrivacyIndicator />
          <ThemeSwitcher />
        </div>
      </header>

      {/* Upload + status */}
      <section className="mb-4 flex items-center gap-4">
        <UploadButton />
        {activeEntry && (
          <button
            type="button"
            onClick={() => setBuilderOpen(true)}
            className="text-xs px-3 py-1 rounded hover:opacity-80"
            style={{
              color: 'var(--color-accent)',
              border: '1px dashed var(--color-accent)',
            }}
          >
            + Widget
          </button>
        )}
        {activeEntry && (
          <span
            className="text-xs px-2 py-1 rounded tabular-nums"
            style={{
              background: 'var(--color-accent-subtle)',
              color: 'var(--color-accent)',
            }}
          >
            {activeEntry.rowCount.toLocaleString()} satır
          </span>
        )}
        {status.kind === 'loading' && (
          <div className="flex items-center gap-2">
            <div className="spinner" aria-hidden />
            <span className="text-sm" style={{ color: 'var(--color-muted)' }}>
              Parsing {status.fileName}…
            </span>
          </div>
        )}
        {status.kind === 'error' && (
          <span
            className="text-sm"
            style={{ color: 'var(--color-danger)' }}
            role="alert"
          >
            {status.message}
          </span>
        )}
      </section>

      {/* Global filter bar */}
      {activeEntry && (
        <section className="mb-3">
          <FilterBar />
        </section>
      )}

      {/* Widget dashboard */}
      {activeEntry && tableSpec ? (
        <DashboardGrid
          datasetId={activeId}
          widgets={widgets}
          filters={filters}
          onRemove={handleRemoveWidget}
          footer={<div className="h-[420px]"><DataTable title="Data Preview" spec={tableSpec} /></div>}
        />
      ) : (
        <section>
          {status.kind === 'idle' && (
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
              Upload a CSV or XLSX file to get started.
            </p>
          )}
        </section>
      )}

      {/* Privacy detail modal */}
      <PrivacyModal />

      {/* Query Builder modal */}
      {activeEntry && (
        <QueryBuilderModal
          open={builderOpen}
          onClose={() => setBuilderOpen(false)}
          datasetId={activeEntry.id}
          columns={activeEntry.columns}
          onAdd={handleAddWidget}
        />
      )}
    </div>
  );
}
