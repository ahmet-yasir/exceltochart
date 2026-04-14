import { useMemo } from 'react';
import { UploadButton } from '@/features/upload/UploadButton';
import { useDatasetStore } from '@/store/dataset-store';
import { FilterBar } from '@/features/filters/FilterBar';
import { KpiCard } from '@/widgets/KpiCard';
import { BarChartWidget } from '@/widgets/BarChart';
import { LineChartWidget } from '@/widgets/LineChart';
import { PieChartWidget } from '@/widgets/PieChart';
import { DataTable } from '@/widgets/DataTable';
import type { QuerySpec } from '@/types/query';

/**
 * Phase 4 dashboard shell: upload a file, see widgets populated with
 * real aggregated data. Global filters (manual + drill-down) are
 * injected into every widget's QuerySpec via the Zustand store.
 */
export function App(): JSX.Element {
  const status = useDatasetStore((s) => s.status);
  const activeId = useDatasetStore((s) => s.activeDatasetId);
  const datasets = useDatasetStore((s) => s.datasets);
  const filters = useDatasetStore((s) => s.filters);
  const activeEntry = activeId ? datasets.get(activeId) : undefined;

  // Build demo specs from the active dataset's columns.
  // Global filters are spread into every spec so all widgets react together.
  const specs = useMemo(() => {
    if (!activeEntry) return null;
    const cols = activeEntry.columns;
    const source = activeEntry.id;

    // Since Phase 1 uses all_varchar=true to prevent data corruption, all sqlTypes are VARCHAR.
    // We use the first column for grouping, and the second (or first) for counting rows.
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
    <div className="min-h-screen p-6 max-w-7xl mx-auto">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold">exceltochats</h1>
        <p className="text-sm" style={{ color: 'var(--color-muted)' }}>
          Privacy-first BI — your data never leaves this browser.
        </p>
      </header>

      <section className="mb-6 flex items-center gap-4">
        <UploadButton />
        {status.kind === 'loading' && (
          <div className="flex items-center gap-2">
            <div className="spinner" aria-hidden />
            <span
              className="text-sm"
              style={{ color: 'var(--color-muted)' }}
            >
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

      {/* Global filter bar — shown when a dataset is active */}
      {activeEntry && (
        <section className="mb-4">
          <FilterBar />
        </section>
      )}

      {/* Widget dashboard — shown when data is loaded */}
      {specs ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* KPI row */}
          <div className="h-[140px]">
            <KpiCard
              title="Unique Categories"
              spec={specs.kpiSpec}
              label={`Count distinct of ${specs.kpiSpec.metrics[0]!.column}`}
            />
          </div>
          <div className="h-[140px]">
            <KpiCard
              title="Row Count"
              spec={specs.countSpec}
              label="Total rows"
              format={(v) => Math.round(v).toLocaleString()}
            />
          </div>

          {/* Charts — span 2 columns each */}
          {specs.groupSpec && (
            <>
              <div className="md:col-span-2 h-[320px]">
                <BarChartWidget
                  title="Top Categories (Bar)"
                  spec={specs.groupSpec}
                />
              </div>
              <div className="md:col-span-2 h-[320px]">
                <LineChartWidget
                  title="Top Categories (Line)"
                  spec={specs.groupSpec}
                />
              </div>
              <div className="md:col-span-2 h-[320px]">
                <PieChartWidget
                  title="Distribution (Pie)"
                  spec={specs.groupSpec}
                />
              </div>
            </>
          )}

          {/* Data table — full width */}
          <div className="lg:col-span-4 md:col-span-2 h-[400px]">
            <DataTable title="Data Preview" spec={specs.tableSpec} />
          </div>
        </div>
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
    </div>
  );
}
