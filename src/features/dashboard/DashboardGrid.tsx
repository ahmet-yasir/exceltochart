import { type ReactNode, type Ref } from 'react';
import { ResponsiveGridLayout, useContainerWidth } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';

import {
  GRID_BREAKPOINTS,
  GRID_COLS,
  type GridBreakpoint,
} from './default-layouts';
import { usePersistedLayout } from './use-persisted-layout';

type DashboardGridProps = {
  datasetId: string | null;
  children: ReactNode;
};

/**
 * Responsive drag-and-drop dashboard grid.
 *
 * - Uses react-grid-layout ResponsiveGridLayout.
 * - Breakpoints: lg (4 col), md (2 col), sm/xs (1 col).
 * - Layout is loaded from / persisted to IndexedDB.
 */
export function DashboardGrid({
  datasetId,
  children,
}: DashboardGridProps): JSX.Element {
  const { width, containerRef, mounted } = useContainerWidth({
    initialWidth: 1200,
  });

  const { layouts, onLayoutChange, loaded } = usePersistedLayout(datasetId);

  return (
    <div ref={containerRef as Ref<HTMLDivElement>}>
      {mounted && loaded && (
        <ResponsiveGridLayout<GridBreakpoint>
          width={width}
          layouts={layouts}
          breakpoints={GRID_BREAKPOINTS}
          cols={GRID_COLS}
          rowHeight={80}
          margin={[16, 16] as const}
          containerPadding={[0, 0] as const}
          onLayoutChange={onLayoutChange}
          dragConfig={{ enabled: true, handle: '.widget-drag-handle', threshold: 3, bounded: false }}
          resizeConfig={{ enabled: true, handles: ['se'] }}
          autoSize
        >
          {children}
        </ResponsiveGridLayout>
      )}
    </div>
  );
}
