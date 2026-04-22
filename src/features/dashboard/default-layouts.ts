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
  md: 4,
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
const CHART_H = 5;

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
  extraH = 0,
): LayoutItem {
  const h = dims.h + extraH;
  return {
    i: id,
    x,
    y,
    w: dims.w,
    h,
    minW: dims.w,
    maxW: dims.w,
    minH: h,
    maxH: h,
    isResizable: false,
  };
}

/**
 * Compute the effective layout for a zone given:
 * - `widgetIds` — the current widget ids in the zone, in display order
 * - `persisted` — optional persisted layout from IndexedDB
 * - `extraRowsById` — per-widget extra rows (e.g. from multi-line notes)
 *
 * Known widgets keep their persisted position; unknown (newly-added)
 * widgets are appended below the persisted rows in a deterministic
 * left-to-right, top-to-bottom pattern. Stale persisted items whose
 * widget no longer exists are dropped. Every item's dims are clamped to
 * the current `zoneDims` + extraH, so older persisted heights (or stale
 * extraH from a previous note length) are rewritten on render.
 *
 * Extra rows stay **per widget** — a long note on one card grows that
 * card's cell only; shorter neighbours keep their base height and leave
 * empty space below their body. Row spacing still honours the tallest
 * card so the next row never overlaps it.
 */
export function computeZoneLayout(
  zone: LayoutZone,
  widgetIds: readonly string[],
  persisted: readonly LayoutItem[] | undefined,
  extraRowsById?: Readonly<Record<string, number>>,
): LayoutItem[] {
  const dims = zoneDims(zone);
  const persistedMap = new Map(
    (persisted ?? []).map((item) => [item.i, item] as const),
  );

  const getExtra = (id: string): number => extraRowsById?.[id] ?? 0;

  type Placement = { id: string; x: number; y: number; extra: number };
  const placements: Placement[] = [];

  const missing: string[] = [];
  for (const id of widgetIds) {
    const p = persistedMap.get(id);
    if (p) {
      placements.push({ id, x: p.x, y: p.y, extra: getExtra(id) });
    } else {
      missing.push(id);
    }
  }

  // Append new widgets below the tallest kept widget so they never
  // overlap a neighbour whose note grew its cell.
  const baseY = placements.reduce(
    (max, p) => Math.max(max, p.y + dims.h + p.extra),
    0,
  );

  // Stream new widgets left-to-right, stepping each new row by
  // `dims.h + max(extra)` of the row that just completed.
  let yCursor = baseY;
  let rowMaxExtra = 0;
  missing.forEach((id, idx) => {
    const row = Math.floor(idx / dims.cols);
    const col = idx % dims.cols;
    if (col === 0 && row > 0) {
      yCursor += dims.h + rowMaxExtra;
      rowMaxExtra = 0;
    }
    const extra = getExtra(id);
    rowMaxExtra = Math.max(rowMaxExtra, extra);
    placements.push({ id, x: col, y: yCursor, extra });
  });

  return placements.map((p) => makeItem(p.id, p.x, p.y, dims, p.extra));
}
