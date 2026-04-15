import type { LayoutItem } from 'react-grid-layout';
import type { LayoutZone } from '@/persistence/config-db';

export type GridBreakpoint = 'lg' | 'md' | 'sm' | 'xs';

/** Breakpoint → min-width mapping (in px). */
export const GRID_BREAKPOINTS: Record<GridBreakpoint, number> = {
  lg: 1200,
  md: 768,
  sm: 480,
  xs: 0,
};

/** Columns for the KPI zone (4 per row on lg). */
export const KPI_COLS: Record<GridBreakpoint, number> = {
  lg: 4,
  md: 2,
  sm: 1,
  xs: 1,
};

/** Columns for the chart zone (2 per row on lg). */
export const CHART_COLS: Record<GridBreakpoint, number> = {
  lg: 2,
  md: 2,
  sm: 1,
  xs: 1,
};

/** Footprint of a KPI card. */
const KPI_W = 1;
const KPI_H = 2;

/** Footprint of a chart widget. */
const CHART_W = 1;
const CHART_H = 4;

type ZoneDims = {
  w: number;
  h: number;
  cols: number;
};

function zoneDims(zone: LayoutZone): ZoneDims {
  return zone === 'kpi'
    ? { w: KPI_W, h: KPI_H, cols: KPI_COLS.lg }
    : { w: CHART_W, h: CHART_H, cols: CHART_COLS.lg };
}

/** Build a fixed-size, non-resizable layout item at the given position. */
function makeItem(
  id: string,
  x: number,
  y: number,
  dims: ZoneDims,
): LayoutItem {
  return {
    i: id,
    x,
    y,
    w: dims.w,
    h: dims.h,
    minW: dims.w,
    maxW: dims.w,
    minH: dims.h,
    maxH: dims.h,
    isResizable: false,
  };
}

/**
 * Compute the effective layout for a zone given:
 * - `widgetIds` — the current widget ids in the zone, in display order
 * - `persisted` — optional persisted layout from IndexedDB
 *
 * Known widgets keep their persisted position; unknown (newly-added)
 * widgets are appended below the persisted rows in a deterministic
 * left-to-right, top-to-bottom pattern. Stale persisted items whose
 * widget no longer exists are dropped.
 */
export function computeZoneLayout(
  zone: LayoutZone,
  widgetIds: readonly string[],
  persisted: readonly LayoutItem[] | undefined,
): LayoutItem[] {
  const dims = zoneDims(zone);
  const persistedMap = new Map(
    (persisted ?? []).map((item) => [item.i, item] as const),
  );

  const kept: LayoutItem[] = [];
  const missing: string[] = [];

  for (const id of widgetIds) {
    const p = persistedMap.get(id);
    if (p) kept.push(p);
    else missing.push(id);
  }

  // New widgets get appended below the existing rows.
  const baseY = kept.reduce((max, item) => Math.max(max, item.y + item.h), 0);

  const appended = missing.map((id, idx) => {
    const row = Math.floor(idx / dims.cols);
    const col = idx % dims.cols;
    return makeItem(id, col, baseY + row * dims.h, dims);
  });

  return [...kept, ...appended];
}
