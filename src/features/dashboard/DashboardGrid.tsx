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
import { useModeStore } from '@/store/mode-store';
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
// Standard chart kinds participate in the 2-column RGL layout.
const CHART_KINDS = new Set<WidgetKind>(['bar', 'line', 'pie']);
// Compare-table widgets render in a separate full-width vertical stack
// above the chart RGL — they're row-spanning by design (D-020 follow-up).
const COMPARE_TABLE_KIND: WidgetKind = 'compare-table';

/**
 * Estimate how many extra grid rows a widget needs to host its note without
 * crowding out the chart area. Counts explicit line breaks — about one extra
 * row per two note lines after the first.
 */
function noteExtraRows(note?: string): number {
  if (!note) return 0;
  const lineCount = note.split('\n').length;
  return Math.max(0, Math.ceil((lineCount - 1) / 2));
}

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
  const mode = useModeStore((s) => s.mode);
  const kpiWidgets = useMemo(
    () => widgets.filter((w) => KPI_KIND.has(w.kind)),
    [widgets],
  );
  const chartWidgets = useMemo(
    () => widgets.filter((w) => CHART_KINDS.has(w.kind)),
    [widgets],
  );
  const compareTableWidgets = useMemo(
    () => widgets.filter((w) => w.kind === COMPARE_TABLE_KIND),
    [widgets],
  );

  const extraRowsById = useMemo(() => {
    const map: Record<string, number> = {};
    for (const w of widgets) {
      map[w.id] = noteExtraRows(w.note);
    }
    return map;
  }, [widgets]);

  return (
    <div className="flex flex-col gap-10">
      <GridZone
        zone="kpi"
        datasetId={datasetId}
        mode={mode}
        cols={KPI_COLS}
        rowHeight={60}
        margin={[12, 8]}
        widgets={kpiWidgets}
        filters={filters}
        onRemove={onRemove}
        extraRowsById={extraRowsById}
      />
      {compareTableWidgets.length > 0 && (
        <div className="flex flex-col gap-3">
          {compareTableWidgets.map((w) => (
            <div key={w.id} className="w-full" style={{ minHeight: 320 }}>
              <Widget widget={w} filters={filters} onRemove={onRemove} />
            </div>
          ))}
        </div>
      )}
      <GridZone
        zone="chart"
        datasetId={datasetId}
        mode={mode}
        cols={CHART_COLS}
        rowHeight={80}
        margin={[6, 6]}
        widgets={chartWidgets}
        filters={filters}
        onRemove={onRemove}
        extraRowsById={extraRowsById}
      />
      {footer}
    </div>
  );
}

type GridZoneProps = {
  zone: LayoutZone;
  datasetId: string | null;
  mode: 'normal' | 'compare';
  cols: Record<GridBreakpoint, number>;
  rowHeight: number;
  margin: readonly [number, number];
  widgets: WidgetConfig[];
  filters: FilterExpression[];
  onRemove: (id: string) => void;
  extraRowsById: Readonly<Record<string, number>>;
};

function GridZone({
  zone,
  datasetId,
  mode,
  cols,
  rowHeight,
  margin,
  widgets,
  filters,
  onRemove,
  extraRowsById,
}: GridZoneProps): JSX.Element | null {
  const widgetIds = useMemo(() => widgets.map((w) => w.id), [widgets]);
  const { width, containerRef, mounted } = useContainerWidth({
    initialWidth: 1200,
  });
  const { layouts, onLayoutChange, loaded } = usePersistedLayout(
    datasetId,
    mode,
    zone,
    widgetIds,
    extraRowsById,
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
          margin={margin}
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
