import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UploadButton } from '@/features/upload/UploadButton';
import { useDatasetStore, effectiveDashboardName } from '@/store/dataset-store';
import { useWidgetsStore } from '@/store/widgets-store';
import { useUiStore } from '@/store/ui-store';
import { FilterBar } from '@/features/filters/FilterBar';
import { ManagePinnedFiltersButton } from '@/features/filters/pinned/ManagePinnedFiltersButton';
import { ColumnSettingsButton } from '@/features/column-settings/ColumnSettingsButton';
import { ColumnMatchCheckButton } from '@/features/column-settings/ColumnMatchCheckButton';
import { ValueGroupingsButton } from '@/features/value-groupings/ValueGroupingsButton';
import { SaveLoadButtons } from '@/features/save-load/SaveLoadButtons';
import { ExcelExportButton } from '@/features/export/ExcelExportButton';
import { DashboardPdfButton } from '@/features/export/DashboardPdfButton';
import { DashboardGrid } from '@/features/dashboard/DashboardGrid';
import { QueryBuilderModal } from '@/features/query-builder/QueryBuilderModal';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { PrivacyIndicator } from '@/components/PrivacyIndicator';
import { PrivacyModal } from '@/components/PrivacyModal';
import { Sidebar, SidebarSection } from '@/components/Sidebar';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { useModeStore } from '@/store/mode-store';
import { ModeToggle } from '@/components/ModeToggle';
import { CompareConfigPanel } from '@/features/compare/CompareConfigPanel';
import { formatPeriod } from '@/features/compare/format-period';
import { useCompareConfigStore } from '@/store/compare-config-store';
import { DataTable } from '@/widgets/DataTable';
import { configDb } from '@/persistence/config-db';
import type { QuerySpec } from '@/types/query';
import type { WidgetConfig } from '@/types/widget';

/**
 * Dashboard shell: collapsible sidebar for management tools,
 * main area with filter bar + widget grid + data table.
 */
export function App(): JSX.Element {
  const { t } = useTranslation();
  const status = useDatasetStore((s) => s.status);
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const filters = useDatasetStore((s) => s.filters);
  const activeEntry = activeId ? datasets.get(activeId) : undefined;

  const widgets = useWidgetsStore((s) => s.widgets);
  const widgetsDatasetId = useWidgetsStore((s) => s.datasetId);
  const widgetsMode = useWidgetsStore((s) => s.mode);
  const loadForDataset = useWidgetsStore((s) => s.loadForDataset);
  const addWidget = useWidgetsStore((s) => s.addWidget);
  const removeWidget = useWidgetsStore((s) => s.removeWidget);
  const clearWidgets = useWidgetsStore((s) => s.clear);
  const setValueGroupings = useDatasetStore((s) => s.setValueGroupings);
  const mode = useModeStore((s) => s.mode);
  const compareConfig = useCompareConfigStore((s) => s.config);

  const sidebarOpen = useUiStore((s) => s.sidebarOpen);
  const builderOpen = useUiStore((s) => s.activeModal === 'query-builder');
  const setActiveModal = useUiStore((s) => s.setActiveModal);

  // Load / seed widgets when the active (dataset, mode) changes.
  useEffect(() => {
    if (!activeEntry) {
      clearWidgets();
      return;
    }
    if (widgetsDatasetId !== activeEntry.id || widgetsMode !== mode) {
      void loadForDataset(activeEntry.id, activeEntry.columns, mode);
    }
  }, [
    activeEntry,
    widgetsDatasetId,
    widgetsMode,
    mode,
    loadForDataset,
    clearWidgets,
  ]);

  // Prime value groupings from Dexie once per active dataset so charts
  // render with mapped labels even before the user opens the editor.
  // Key on `activeId` (not `activeEntry`): setValueGroupings produces a
  // fresh DatasetEntry reference for the same id, so depending on the
  // whole entry would re-fire this effect after every save, read Dexie,
  // call setValueGroupings again, and loop indefinitely.
  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    void configDb.valueGroupings
      .get(activeId)
      .then((entry) => {
        if (cancelled || !entry) return;
        setValueGroupings(activeId, entry.groupings);
      })
      .catch((err: unknown) => {
        console.warn('valueGroupings load failed', err);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, setValueGroupings]);

  // Static table preview (not user-managed in Step 5).
  const tableSpec = useMemo<QuerySpec | null>(() => {
    if (!activeEntry) return null;
    // Pass transforms for filtered columns so filter values (mapped labels
    // like "İç Anadolu") match rows whose raw value is one of the sources.
    const groupings = activeEntry.valueGroupings;
    let transforms: QuerySpec['transforms'];
    if (groupings) {
      for (const f of filters) {
        const t = groupings[f.column];
        if (t) {
          transforms ??= {};
          transforms[f.column] = t;
        }
      }
    }
    const spec: QuerySpec = {
      source: activeEntry.id,
      filters,
      groupBy: [],
      metrics: [],
      limit: 500,
    };
    if (transforms) spec.transforms = transforms;
    return spec;
  }, [activeEntry, filters]);

  const handleRemoveWidget = (id: string): void => {
    void removeWidget(id);
  };

  const handleAddWidget = (cfg: WidgetConfig): void => {
    void addWidget(cfg);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Skip-to-content link — visible only on keyboard focus, lets
          screen-reader / keyboard users jump past the sidebar. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[300] focus:px-3 focus:py-1.5 focus:rounded focus:shadow-lg"
        style={{
          background: 'var(--color-accent)',
          color: '#fff',
        }}
      >
        {t('common.skipToContent')}
      </a>

      {/* Sidebar with all management tools */}
      <Sidebar>
        <SidebarSection title={t('sidebar.section.data')}>
          <UploadButton />
          {status.kind === 'loading' && (
            <div className="flex items-center gap-2 px-1">
              <div className="spinner" aria-hidden />
              <span className="text-xs" style={{ color: 'var(--color-muted)' }}>
                {t('upload.loadingFile', { fileName: status.fileName })}
              </span>
            </div>
          )}
          {status.kind === 'error' && (
            <span
              className="text-xs px-1"
              style={{ color: 'var(--color-danger)' }}
              role="alert"
            >
              {status.message}
            </span>
          )}
        </SidebarSection>

        {activeEntry && (
          <>
            <div
              className="my-1 border-t"
              style={{ borderColor: 'var(--color-border)' }}
            />

            <SidebarSection title={t('mode.label')}>
              <ModeToggle />
            </SidebarSection>

            <div
              className="my-1 border-t"
              style={{ borderColor: 'var(--color-border)' }}
            />

            <SidebarSection title={t('sidebar.section.widget')}>
              <button
                type="button"
                onClick={() => setActiveModal('query-builder')}
                className="text-xs px-3 py-2 rounded hover:opacity-80 text-left"
                style={{
                  color: 'var(--color-accent)',
                  border: '1px dashed var(--color-accent)',
                }}
              >
                {t('widgetActions.addWidget')}
              </button>
            </SidebarSection>

            <div
              className="my-1 border-t"
              style={{ borderColor: 'var(--color-border)' }}
            />

            <SidebarSection title={t('sidebar.section.filterSettings')}>
              <ManagePinnedFiltersButton />
            </SidebarSection>

            <div
              className="my-1 border-t"
              style={{ borderColor: 'var(--color-border)' }}
            />

            <SidebarSection title={t('sidebar.section.dataSettings')}>
              <ColumnSettingsButton />
              <ValueGroupingsButton />
            </SidebarSection>

            <div
              className="my-1 border-t"
              style={{ borderColor: 'var(--color-border)' }}
            />

            <SidebarSection title={t('sidebar.section.dashboard')}>
              <SaveLoadButtons />
              <ExcelExportButton />
              <DashboardPdfButton />
              <ColumnMatchCheckButton />
            </SidebarSection>
          </>
        )}

        <div
          className="my-1 border-t"
          style={{ borderColor: 'var(--color-border)' }}
        />

        <SidebarSection title={t('sidebar.section.preferences')}>
          <ThemeSwitcher />
          <LanguageSwitcher />
        </SidebarSection>

        <div className="mt-auto pt-3 pb-2 px-1">
          <PrivacyIndicator />
        </div>
      </Sidebar>

      {/* Main content area */}
      <main
        id="main-content"
        tabIndex={-1}
        className={`flex-1 min-h-screen px-6 py-4 sm:px-10 lg:px-14 ${
          sidebarOpen ? 'sm:ml-[280px]' : ''
        }`}
        style={{ transition: 'margin-left 0.25s ease' }}
      >
        {/* Compact header */}
        <header className="flex items-center gap-3 mb-4 pl-10">
          <h1
            className="text-lg font-semibold shrink-0"
            style={{ color: 'var(--color-fg)' }}
          >
            exceltocharts
          </h1>
          {activeEntry && <DashboardNameInput entry={activeEntry} />}
        </header>

        {/* Compare-mode banner + config panel (D-020). Banner shows the
            active comparison labels once configured ("Mart 2025 vs Mart
            2024"); the panel below it lets the user pick / change them. */}
        {mode === 'compare' && activeEntry && (
          <>
            <div
              role="status"
              className="mb-3 px-3 py-2 rounded text-xs flex items-center gap-2 flex-wrap"
              style={{
                background:
                  'color-mix(in srgb, var(--color-accent) 12%, var(--color-surface))',
                border: '1px solid var(--color-accent)',
                color: 'var(--color-fg)',
              }}
            >
              {compareConfig ? (
                <>
                  <span
                    className="text-[10px] px-2 py-0.5 rounded font-semibold"
                    style={{ background: 'var(--color-accent)', color: '#fff' }}
                  >
                    {formatPeriod(t, compareConfig.granularity, compareConfig.periodA)}
                  </span>
                  <span style={{ color: 'var(--color-muted)' }}>vs</span>
                  <span
                    className="text-[10px] px-2 py-0.5 rounded font-semibold"
                    style={{
                      background:
                        'color-mix(in srgb, #d97706 80%, var(--color-bg))',
                      color: '#fff',
                    }}
                  >
                    {formatPeriod(t, compareConfig.granularity, compareConfig.periodB)}
                  </span>
                  <span
                    className="text-[10px]"
                    style={{ color: 'var(--color-muted)' }}
                  >
                    · {compareConfig.dateColumn}
                  </span>
                </>
              ) : (
                t('mode.compareBanner')
              )}
            </div>
            <CompareConfigPanel />
          </>
        )}

        {/* Widget dashboard */}
        {activeEntry && tableSpec ? (
          <div className="flex flex-col gap-3">
            <FilterBar />
            <DashboardGrid
              datasetId={activeId}
              widgets={widgets}
              filters={filters}
              onRemove={handleRemoveWidget}
              footer={
                <div className="w-full">
                  <DataTable title="Data Preview" spec={tableSpec} />
                </div>
              }
            />
          </div>
        ) : (
          <section className="flex items-center justify-center h-[60vh]">
            {status.kind === 'idle' && (
              <div className="text-center">
                <p
                  className="text-sm mb-3"
                  style={{ color: 'var(--color-muted)' }}
                >
                  Başlamak için sol panelden bir CSV veya XLSX dosyası yükleyin.
                </p>
                <button
                  type="button"
                  onClick={() => useUiStore.getState().setSidebarOpen(true)}
                  className="text-xs px-4 py-2 rounded-md text-white"
                  style={{ background: 'var(--color-accent)' }}
                >
                  Paneli Aç
                </button>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Privacy detail modal */}
      <PrivacyModal />

      {/* Query Builder modal */}
      {activeEntry && (
        <QueryBuilderModal
          open={builderOpen}
          onClose={() => setActiveModal(null)}
          datasetId={activeEntry.id}
          columns={activeEntry.columns}
          onAdd={handleAddWidget}
        />
      )}
    </div>
  );
}

/**
 * Inline-editable dashboard label rendered next to the app title.
 * Local state mirrors the entry so typing is responsive; commits to
 * the store on blur / Enter. Empty submission falls back to the file
 * basename so users can always see *something*.
 */
function DashboardNameInput({
  entry,
}: {
  entry: { id: string; fileName: string; dashboardName?: string };
}): JSX.Element {
  const setDashboardName = useDatasetStore((s) => s.setDashboardName);
  const effective = effectiveDashboardName(entry);
  const [draft, setDraft] = useState(effective);

  // Re-seed local draft when switching datasets or after an external
  // setDashboardName call (e.g. persisted name loaded post-upload).
  useEffect(() => {
    setDraft(effective);
  }, [effective]);

  const commit = (): void => {
    const next = draft.trim();
    // Only persist when the user actually changed something — avoid
    // writing the file-basename default back into Dexie on every blur.
    if (next === effective) return;
    setDashboardName(entry.id, next);
  };

  return (
    <input
      type="text"
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          setDraft(effective);
          (e.target as HTMLInputElement).blur();
        }
      }}
      placeholder={effective}
      aria-label="Pano adı"
      title="Pano adı"
      className="text-sm px-2 py-1 rounded flex-1 min-w-0 max-w-md"
      style={{
        background: 'transparent',
        color: 'var(--color-fg)',
        border: '1px solid transparent',
      }}
      onFocus={(e) =>
        (e.currentTarget.style.borderColor = 'var(--color-border)')
      }
    />
  );
}
