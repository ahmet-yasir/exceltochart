import { useMemo } from 'react';
import { UploadButton } from '@/features/upload/UploadButton';
import { useDatasetStore } from '@/store/dataset-store';
import { FilterBar } from '@/features/filters/FilterBar';
import { DashboardGrid } from '@/features/dashboard/DashboardGrid';
import { WIDGET_IDS } from '@/features/dashboard/default-layouts';
import { ThemeSwitcher } from '@/components/ThemeSwitcher';
import { PrivacyIndicator } from '@/components/PrivacyIndicator';
import { PrivacyModal } from '@/components/PrivacyModal';
import { KpiCard } from '@/widgets/KpiCard';
import { BarChartWidget } from '@/widgets/BarChart';
import { LineChartWidget } from '@/widgets/LineChart';
import { PieChartWidget } from '@/widgets/PieChart';
import { DataTable } from '@/widgets/DataTable';
import type { QuerySpec } from '@/types/query';

/**
 * Phase 5 dashboard shell: drag-and-drop grid layout, 4 themes,
 * privacy indicator, and persisted widget positions.
 */
export function App(): JSX.Element {
  const status = useDatasetStore((s) => s.status);
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const filters = useDatasetStore((s) => s.filters);
  const activeEntry = activeId ? datasets.get(activeId) : undefined;

  // Build specs from the active dataset's columns.
  const specs = useMemo(() => {
    if (!activeEntry) return null;
    const cols = activeEntry.columns;
    const source = activeEntry.id;

    const strCol = cols[0];
    const countCol = cols[1] ?? cols[0];
    if (!strCol || !countCol) return null;

    const kpiSpec: QuerySpec = {
      source,
      filters,
      groupBy: [],
      metrics: [{ column: strCol.name, aggregation: 'count_distinct', alias: 'unique_groups' }],
    };

    const countSpec: QuerySpec = {
      source,
      filters,
      groupBy: [],
      metrics: [{ column: countCol.name, aggregation: 'count', alias: 'count' }],
    };

    const groupSpec: QuerySpec | null = strCol
      ? {
          source,
          filters,
          groupBy: [strCol.name],
          metrics: [
            { column: countCol.name, aggregation: 'count', alias: 'count' },
          ],
          limit: 10,
        }
      : null;

    const tableSpec: QuerySpec = {
      source,
      filters,
      groupBy: [],
      metrics: [],
      limit: 500,
    };

    return { kpiSpec, countSpec, groupSpec, tableSpec };
  }, [activeEntry, filters]);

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
            exceltochats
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

      {/* Widget dashboard — hierarchical zones (KPI → charts → table) */}
      {specs ? (
        <DashboardGrid
          datasetId={activeId}
          kpi={
            <>
              <div key={WIDGET_IDS.kpiUnique} className="h-full">
                <KpiCard
                  title="Unique Categories"
                  spec={specs.kpiSpec}
                  label={`Count distinct of ${specs.kpiSpec.metrics[0]!.column}`}
                />
              </div>
              <div key={WIDGET_IDS.kpiCount} className="h-full">
                <KpiCard
                  title="Row Count"
                  spec={specs.countSpec}
                  label="Total rows"
                  format={(v) => Math.round(v).toLocaleString()}
                />
              </div>
            </>
          }
          chart={
            specs.groupSpec ? (
              <>
                <div key={WIDGET_IDS.barChart} className="h-full">
                  <BarChartWidget title="Top Categories (Bar)" spec={specs.groupSpec} />
                </div>
                <div key={WIDGET_IDS.lineChart} className="h-full">
                  <LineChartWidget title="Top Categories (Line)" spec={specs.groupSpec} />
                </div>
                <div key={WIDGET_IDS.pieChart} className="h-full">
                  <PieChartWidget title="Distribution (Pie)" spec={specs.groupSpec} />
                </div>
              </>
            ) : null
          }
          table={<DataTable title="Data Preview" spec={specs.tableSpec} />}
        />
      ) : (
        <section>
          {status.kind === 'idle' && (
            <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
              Upload a CSV or XLSX file to get started.
            </p>
          )}
          {status.kind === 'ready' && !specs && (
            <p className="text-sm" style={{ color: 'var(--color-danger)' }}>
              Could not generate dashboard preview (not enough columns).
            </p>
          )}
        </section>
      )}

      {/* Privacy detail modal */}
      <PrivacyModal />
    </div>
  );
}
