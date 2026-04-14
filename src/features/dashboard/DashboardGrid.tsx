import { type ReactNode, type Ref } from 'react';
import { ResponsiveGridLayout, useContainerWidth } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';

import {
  CHART_COLS,
  GRID_BREAKPOINTS,
  KPI_COLS,
  type GridBreakpoint,
} from './default-layouts';
import { usePersistedLayout } from './use-persisted-layout';
import type { LayoutZone } from '@/persistence/config-db';

type DashboardGridProps = {
  datasetId: string | null;
  kpi: ReactNode;
  chart: ReactNode;
  table: ReactNode;
};

/**
 * Hierarchical dashboard: filter (outside) → KPI zone → chart zone → table.
 *
 * - Each zone is an independent `ResponsiveGridLayout` so widgets can only
 *   move within their own tier (no chart dragged above KPIs, etc.).
 * - KPI zone: 4 cols on lg, fixed 1×2 widgets, resize off.
 * - Chart zone: 2 cols on lg, fixed 1×4 widgets, resize off.
 * - Table zone: static, full-width, not wrapped in RGL (cannot be moved).
 * - Horizontal-only drag emerges naturally when widgets fit on a single row;
 *   adding more widgets wraps and enables vertical drag.
 */
export function DashboardGrid({
  datasetId,
  kpi,
  chart,
  table,
}: DashboardGridProps): JSX.Element {
  return (
    <div className="flex flex-col gap-4">
      <GridZone
        zone="kpi"
        datasetId={datasetId}
        cols={KPI_COLS}
        rowHeight={60}
      >
        {kpi}
      </GridZone>
      <GridZone
        zone="chart"
        datasetId={datasetId}
        cols={CHART_COLS}
        rowHeight={80}
      >
        {chart}
      </GridZone>
      <div className="h-[420px]">{table}</div>
    </div>
  );
}

type GridZoneProps = {
  zone: LayoutZone;
  datasetId: string | null;
  cols: Record<GridBreakpoint, number>;
  rowHeight: number;
  children: ReactNode;
};

function GridZone({
  zone,
  datasetId,
  cols,
  rowHeight,
  children,
}: GridZoneProps): JSX.Element {
  const { width, containerRef, mounted } = useContainerWidth({
    initialWidth: 1200,
  });
  const { layouts, onLayoutChange, loaded } = usePersistedLayout(datasetId, zone);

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
          {children}
        </ResponsiveGridLayout>
      )}
    </div>
  );
}
