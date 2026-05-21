import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { UploadButton } from '@/features/upload/UploadButton';
import { UploadDropZone } from '@/features/upload/UploadDropZone';
import { useDatasetStore, effectiveDashboardName } from '@/store/dataset-store';
import { useFiltersStore } from '@/store/filters-store';
import { useWidgetsStore } from '@/store/widgets-store';
import { useUiStore } from '@/store/ui-store';
import { FilterBar } from '@/features/filters/FilterBar';
import { ManagePinnedFiltersForm } from '@/features/filters/pinned/ManagePinnedFiltersModal';
import { usePinnedFiltersStore } from '@/store/pinned-filters-store';
import { ColumnSettingsButton } from '@/features/column-settings/ColumnSettingsButton';
import { ColumnMatchCheckButton } from '@/features/column-settings/ColumnMatchCheckButton';
import { ValueGroupingsButton } from '@/features/value-groupings/ValueGroupingsButton';
import { SaveLoadButtons } from '@/features/save-load/SaveLoadButtons';
import { ExcelExportButton } from '@/features/export/ExcelExportButton';
import { DashboardPdfButton } from '@/features/export/DashboardPdfButton';
import { DashboardGrid } from '@/features/dashboard/DashboardGrid';
import { QueryBuilderForm } from '@/features/query-builder/QueryBuilderModal';
import { WidgetSettingsRightPanel } from '@/features/query-builder/WidgetSettingsModal';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { PrivacyModal } from '@/components/PrivacyModal';
import { Sidebar } from '@/components/Sidebar';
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
  const { t, i18n } = useTranslation();
  const status = useDatasetStore((s) => s.status);
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const filters = useFiltersStore((s) => s.filters);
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
  const pinnedCols = usePinnedFiltersStore((s) => s.columns);

  const setActiveNav = useUiStore((s) => s.setActiveNav);
  const widgetSettingsTarget = useUiStore((s) => s.widgetSettingsTarget);
  const setWidgetSettingsTarget = useUiStore((s) => s.setWidgetSettingsTarget);
  const updateWidget = useWidgetsStore((s) => s.updateWidget);
  const settingsWidget = widgetSettingsTarget
    ? widgets.find((w) => w.id === widgetSettingsTarget)
    : undefined;

  // Load / seed widgets when the active (dataset, mode) changes.
  // Depend on the *id* and the columns array specifically — depending on
  // the whole entry would re-fire this effect every time setDatasetProfile
  // or setValueGroupings produces a fresh entry reference (same id, same
  // schema), churning loadForDataset's first synchronous `set({ widgets:
  // [] })` and remounting every chart in a tight cycle.
  const activeColumns = activeEntry?.columns;
  useEffect(() => {
    if (!activeId || !activeColumns) {
      clearWidgets();
      return;
    }
    if (widgetsDatasetId !== activeId || widgetsMode !== mode) {
      void loadForDataset(activeId, activeColumns, mode);
    }
  }, [
    activeId,
    activeColumns,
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

  const dataSubPanel = (
    <div className="flex flex-col gap-2">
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
      {activeEntry && (
        <div
          className="flex items-center gap-2 rounded-md mt-1"
          style={{
            padding: '7px 8px',
            background: 'var(--color-hover)',
            border: '1px solid var(--color-border)',
          }}
        >
          <span
            className="shrink-0 rounded-full"
            style={{
              width: 7,
              height: 7,
              background: 'var(--color-accent)',
            }}
            aria-hidden
          />
          <div className="min-w-0 flex-1">
            <div
              className="text-xs truncate"
              style={{ color: 'var(--color-fg)' }}
              title={effectiveDashboardName(activeEntry)}
            >
              {effectiveDashboardName(activeEntry)}
            </div>
            <div
              className="truncate"
              style={{ fontSize: '10px', color: 'var(--color-muted)' }}
            >
              {t('sidebar.data.rowCountLine', {
                rows: activeEntry.rowCount.toLocaleString(i18n.language),
                cols: activeEntry.columns.length,
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const widgetSubPanel = activeEntry ? (
    <QueryBuilderForm
      datasetId={activeEntry.id}
      columns={activeEntry.columns}
      onAdd={handleAddWidget}
      onClose={() => setActiveNav(null)}
    />
  ) : null;

  const filterSubPanel = activeEntry ? (
    <ManagePinnedFiltersForm
      columns={activeEntry.columns}
      pinned={pinnedCols}
      onClose={() => setActiveNav(null)}
    />
  ) : null;

  const dataconfSubPanel = activeEntry ? (
    <div className="flex flex-col gap-2">
      <ColumnSettingsButton />
      <ValueGroupingsButton />
    </div>
  ) : null;

  const dashboardSubPanel = activeEntry ? (
    <div className="flex flex-col gap-2">
      <SaveLoadButtons />
      <ExcelExportButton />
      <DashboardPdfButton />
      <ColumnMatchCheckButton />
    </div>
  ) : null;

  const appearanceSubPanel = (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <span
          className="text-[10px] font-bold uppercase tracking-wide"
          style={{ color: 'var(--color-muted)' }}
        >
          {t('theme.label')}
        </span>
        <ThemeSwitcher />
      </div>
      <div className="flex flex-col gap-1.5">
        <span
          className="text-[10px] font-bold uppercase tracking-wide"
          style={{ color: 'var(--color-muted)' }}
        >
          {t('language.label')}
        </span>
        <LanguageSwitcher />
      </div>
    </div>
  );

  return (
    <div className="h-screen flex overflow-hidden">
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

      {/* Sidebar rail + sub-panel */}
      <Sidebar
        subPanels={{
          data: dataSubPanel,
          widget: widgetSubPanel,
          filter: filterSubPanel,
          dataconf: dataconfSubPanel,
          dashboard: dashboardSubPanel,
          appearance: appearanceSubPanel,
        }}
      />

      {/* Main content area */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 min-w-0 flex flex-col overflow-hidden"
      >
        {/* Top bar — dashboard name + mode toggle */}
        <div
          className="flex items-center gap-2.5 px-3.5 shrink-0"
          style={{
            height: 'var(--top-bar-height)',
            background: 'var(--color-surface)',
            borderBottom: '1px solid var(--color-border)',
          }}
        >
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span
              className="text-xs font-bold uppercase whitespace-nowrap"
              style={{ color: 'var(--color-muted)', letterSpacing: '0.06em' }}
            >
              {t('topBar.dashboard')}:
            </span>
            {activeEntry && <DashboardNameInput entry={activeEntry} />}
          </div>
          {activeEntry && <ModeToggle />}
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3 sm:px-4 lg:px-5">
        {/* Compare-mode banner + config panel (D-020). Banner shows the
            active comparison labels once configured ("Mart 2025 vs Mart
            2024"); the panel below it lets the user pick / change them. */}
        {mode === 'compare' && activeEntry && (
          <>
            {compareConfig ? (
              <div
                role="status"
                className="mb-3 flex items-stretch rounded-lg overflow-hidden"
                style={{
                  background: 'var(--color-card)',
                  border: '1px solid var(--color-border)',
                  boxShadow: '0 1px 2px var(--color-shadow)',
                }}
              >
                <div
                  className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5"
                  style={{ borderRight: '1px solid var(--color-border)' }}
                >
                  <div
                    className="shrink-0 rounded"
                    style={{ width: 6, height: 30, background: 'var(--color-accent)' }}
                    aria-hidden
                  />
                  <div className="flex flex-col">
                    <span
                      className="text-[9px] font-bold uppercase"
                      style={{ color: 'var(--color-muted)', letterSpacing: '0.08em' }}
                    >
                      {t('mode.panel.periodA')}
                    </span>
                    <span
                      className="text-[13px] font-semibold"
                      style={{ color: 'var(--color-fg)' }}
                    >
                      {formatPeriod(t, compareConfig.granularity, compareConfig.periodA)}
                    </span>
                  </div>
                </div>
                <div
                  className="flex items-center justify-center text-[11px] font-bold uppercase"
                  style={{
                    padding: '0 14px',
                    background: 'var(--color-surface)',
                    color: 'var(--color-muted)',
                    letterSpacing: '0.1em',
                  }}
                >
                  {t('mode.panel.vs')}
                </div>
                <div
                  className="flex-1 flex items-center gap-2.5 px-3.5 py-2.5"
                  style={{ borderLeft: '1px solid var(--color-border)' }}
                >
                  <div
                    className="shrink-0 rounded"
                    style={{ width: 6, height: 30, background: 'var(--color-warning)' }}
                    aria-hidden
                  />
                  <div className="flex flex-col">
                    <span
                      className="text-[9px] font-bold uppercase"
                      style={{ color: 'var(--color-muted)', letterSpacing: '0.08em' }}
                    >
                      {t('mode.panel.periodB')}
                    </span>
                    <span
                      className="text-[13px] font-semibold"
                      style={{ color: 'var(--color-fg)' }}
                    >
                      {formatPeriod(t, compareConfig.granularity, compareConfig.periodB)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div
                role="status"
                className="mb-3 px-3 py-2 rounded-md text-xs"
                style={{
                  background:
                    'color-mix(in srgb, var(--color-accent) 12%, var(--color-surface))',
                  border: '1px solid var(--color-accent)',
                  color: 'var(--color-fg)',
                }}
              >
                {t('mode.compareBanner')}
              </div>
            )}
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
                  <DataTable title={t('dataTable.previewTitle')} spec={tableSpec} />
                </div>
              }
            />
          </div>
        ) : (
          // Empty state — render the drop zone so the landing surface
          // itself accepts files (Phase 10 step 11). The sidebar Upload
          // button stays as the secondary path.
          <UploadDropZone />
        )}
        </div>
      </main>

      {/* Widget settings — right panel (mutually exclusive with sub-panel) */}
      {settingsWidget && (
        <WidgetSettingsRightPanel
          widget={settingsWidget}
          onSave={(patch) => {
            void updateWidget(settingsWidget.id, patch);
          }}
          onClose={() => setWidgetSettingsTarget(null)}
        />
      )}

      {/* Privacy detail modal */}
      <PrivacyModal />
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
  const { t } = useTranslation();
  const setDashboardName = useDatasetStore((s) => s.setDashboardName);
  const effective = effectiveDashboardName(entry);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(effective);

  // Re-seed local draft when switching datasets or after an external
  // setDashboardName call (e.g. persisted name loaded post-upload).
  // Exiting edit mode on dataset swap avoids carrying half-typed names
  // across datasets.
  useEffect(() => {
    setDraft(effective);
    setEditing(false);
  }, [effective]);

  const startEdit = (): void => {
    setDraft(effective);
    setEditing(true);
  };

  const commit = (): void => {
    const next = draft.trim();
    if (next && next !== effective) {
      setDashboardName(entry.id, next);
    } else {
      setDraft(effective);
    }
    setEditing(false);
  };

  const cancel = (): void => {
    setDraft(effective);
    setEditing(false);
  };

  if (!editing) {
    return (
      <div className="flex items-center gap-1.5 flex-1 min-w-0 max-w-md">
        <span
          className="text-sm truncate"
          style={{ color: 'var(--color-fg)' }}
          title={effective}
        >
          {effective}
        </span>
        <button
          type="button"
          onClick={startEdit}
          aria-label={t('dashboardName.edit')}
          title={t('dashboardName.edit')}
          className="shrink-0 flex items-center justify-center p-1 rounded hover:opacity-80 border-0 bg-transparent cursor-pointer"
          style={{ color: 'var(--color-muted)' }}
        >
          <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden>
            <path
              d="M11 2.5l2.5 2.5L5 13.5H2.5V11L11 2.5z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </svg>
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 flex-1 min-w-0 max-w-md">
      <input
        type="text"
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          else if (e.key === 'Escape') cancel();
        }}
        placeholder={effective}
        aria-label={t('dashboardName.label')}
        className="text-sm px-2 py-0.5 rounded flex-1 min-w-0 outline-none"
        style={{
          background: 'var(--color-bg)',
          color: 'var(--color-fg)',
          border: '1px solid var(--color-border)',
        }}
      />
      <button
        type="button"
        onClick={commit}
        className="shrink-0 text-xs px-2 py-1 rounded text-white border-0 cursor-pointer"
        style={{ background: 'var(--color-accent)' }}
      >
        {t('common.save')}
      </button>
    </div>
  );
}
