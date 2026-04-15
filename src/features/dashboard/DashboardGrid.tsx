import { type ReactNode, type Ref, useMemo } from 'react';
import { ResponsiveGridLayout, useContainerWidth } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';

import {
  CHART_COLS,
  GRID_BREAKPOINTS,
  KPI_COLS,
  type GridBreakpoint,
} from './default-layouts';
import { usePersistedLayout } from './use-persisted-layout';
import { Widget } from './Widget';
import type { LayoutZone } from '@/persistence/config-db';
import type { WidgetConfig, WidgetKind } from '@/types/widget';
import type { FilterExpression } from '@/types/query';

type DashboardGridProps = {
  datasetId: string | null;
  widgets: WidgetConfig[];
  filters: FilterExpression[];
  onRemove: (id: string) => void;
  /** Static children rendered below the grid zones (e.g. DataTable). */
  footer?: ReactNode;
};

const KPI_KIND = new Set<WidgetKind>(['kpi']);
const CHART_KINDS = new Set<WidgetKind>(['bar', 'line', 'pie']);

/**
 * Dashboard shell: filter bar (outside) → KPI zone → chart zone → footer.
 * Each zone is an independent `ResponsiveGridLayout` so widgets can only
 * move within their own tier. Widgets are driven by the widgets store.
 */
export function DashboardGrid({
  datasetId,
  widgets,
  filters,
  onRemove,
  footer,
}: DashboardGridProps): JSX.Element {
  const kpiWidgets = useMemo(
    () => widgets.filter((w) => KPI_KIND.has(w.kind)),
    [widgets],
  );
  const chartWidgets = useMemo(
    () => widgets.filter((w) => CHART_KINDS.has(w.kind)),
    [widgets],
  );

  return (
    <div className="flex flex-col gap-4">
      <GridZone
        zone="kpi"
        datasetId={datasetId}
        cols={KPI_COLS}
        rowHeight={60}
        widgets={kpiWidgets}
        filters={filters}
        onRemove={onRemove}
      />
      <GridZone
        zone="chart"
        datasetId={datasetId}
        cols={CHART_COLS}
        rowHeight={80}
        widgets={chartWidgets}
        filters={filters}
        onRemove={onRemove}
      />
      {footer}
    </div>
  );
}

type GridZoneProps = {
  zone: LayoutZone;
  datasetId: string | null;
  cols: Record<GridBreakpoint, number>;
  rowHeight: number;
  widgets: WidgetConfig[];
  filters: FilterExpression[];
  onRemove: (id: string) => void;
};

function GridZone({
  zone,
  datasetId,
  cols,
  rowHeight,
  widgets,
  filters,
  onRemove,
}: GridZoneProps): JSX.Element | null {
  const widgetIds = useMemo(() => widgets.map((w) => w.id), [widgets]);
  const { width, containerRef, mounted } = useContainerWidth({
    initialWidth: 1200,
  });
  const { layouts, onLayoutChange, loaded } = usePersistedLayout(
    datasetId,
    zone,
    widgetIds,
  );

  if (widgets.length === 0) {
    return <div ref={containerRef as Ref<HTMLDivElement>} />;
  }

  return (
    <div ref={containerRef as Ref<HTMLDivElement>}>
      {mounted && loaded && (
        <ResponsiveGridLayout<GridBreakpoint>
          width={width}
          layouts={layouts}
          breakpoints={GRID_BREAKPOINTS}
          cols={cols}
          rowHeight={rowHeight}
          margin={[16, 16] as const}
          containerPadding={[0, 0] as const}
          onLayoutChange={onLayoutChange}
          dragConfig={{
            enabled: true,
            handle: '.widget-drag-handle',
            threshold: 3,
            bounded: false,
          }}
          resizeConfig={{ enabled: false, handles: [] }}
          autoSize
        >
          {widgets.map((w) => (
            <div key={w.id} className="h-full">
              <Widget widget={w} filters={filters} onRemove={onRemove} />
            </div>
          ))}
        </ResponsiveGridLayout>
      )}
    </div>
  );
}
