/**
 * Pure builders for the dashboard-config export DTO.
 *
 * The UI pulls `widgets` / `pinnedFilters` / `columnOverrides` /
 * `valueGroupings` from their respective stores and `layouts` from
 * Dexie, then calls `buildConfig` to produce the on-disk shape.
 *
 * Kept store-free so it's trivially testable.
 */
import type {
  DashboardConfig,
  DashboardLayoutItem,
} from '@/types/dashboard-config';
import { CONFIG_VERSION } from '@/types/dashboard-config';
import type { ColumnMeta, ColumnOverrides } from '@/types/dataset';
import type { ColumnTransform } from '@/types/query';
import type { WidgetConfig } from '@/types/widget';

export type BuildConfigInput = {
  currentColumns: ColumnMeta[];
  widgets: WidgetConfig[];
  pinnedFilters: string[];
  columnOverrides: ColumnOverrides;
  valueGroupings: Record<string, ColumnTransform>;
  layouts: {
    kpi: DashboardLayoutItem[];
    chart: DashboardLayoutItem[];
  };
};

/**
 * Build a `DashboardConfig` DTO from caller-supplied store slices.
 *
 * Widgets are cloned with `datasetId` stripped so the DTO isn't tied
 * to the source dataset's id — the importing session assigns its own.
 */
export function buildConfig(input: BuildConfigInput): DashboardConfig {
  const widgets = input.widgets.map(stripDatasetId);
  return {
    version: CONFIG_VERSION,
    exportedAt: new Date().toISOString(),
    sourceColumns: input.currentColumns.map((c) => ({
      name: c.name,
      sqlType: c.sqlType,
      ...(c.displayFormat ? { displayFormat: c.displayFormat } : {}),
    })),
    widgets,
    pinnedFilters: [...input.pinnedFilters],
    columnOverrides: { ...input.columnOverrides },
    valueGroupings: cloneTransforms(input.valueGroupings),
    layouts: {
      kpi: input.layouts.kpi.map((item) => ({ ...item })),
      chart: input.layouts.chart.map((item) => ({ ...item })),
    },
  };
}

/** Serialize to a pretty-printed JSON string ready for download. */
export function serializeConfig(config: DashboardConfig): string {
  return JSON.stringify(config, null, 2);
}

/**
 * Strip `datasetId` from a widget for export. The importing session
 * rewrites it to whatever dataset is active at import time.
 */
function stripDatasetId(w: WidgetConfig): WidgetConfig {
  // Assigning a sentinel empty string is wrong — downstream consumers
  // rebuild WidgetConfig with the real id, but if the import flow
  // forgets, the widget would attach to a dataset called "". Use a
  // recognisable marker so a missed remap blows up early.
  const { datasetId: _drop, ...rest } = w;
  void _drop;
  return { ...rest, datasetId: '__EXPORTED__' };
}

function cloneTransforms(
  groupings: Record<string, ColumnTransform>,
): Record<string, ColumnTransform> {
  const out: Record<string, ColumnTransform> = {};
  for (const [col, t] of Object.entries(groupings)) {
    if (t.kind === 'map') {
      out[col] = {
        kind: 'map',
        column: t.column,
        mapping: { ...t.mapping },
        fallback: t.fallback,
        ...(t.otherLabel !== undefined ? { otherLabel: t.otherLabel } : {}),
      };
    } else {
      out[col] = {
        kind: 'bin',
        column: t.column,
        bins: t.bins.map((b) => ({ ...b })),
        ...(t.otherLabel !== undefined ? { otherLabel: t.otherLabel } : {}),
      };
    }
  }
  return out;
}
