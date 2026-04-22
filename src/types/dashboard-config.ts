/**
 * Versioned dashboard-config DTO — the on-disk shape produced by
 * `exportConfig` and consumed by `importConfig`.
 *
 * Everything that makes a dashboard look the way it does lives here
 * EXCEPT:
 *  - the raw dataset (datasets stay local; imports bind to whatever
 *    the user has loaded in the current session),
 *  - active filter chips (ephemeral session state),
 *  - the active datasetId (gets remapped on import).
 *
 * `version` is the single source of truth for schema migrations.
 * Incrementing it without a migration step is a breaking change.
 */
import type { WidgetConfig } from './widget';
import type { ColumnMeta, ColumnOverrides } from './dataset';
import type { ColumnTransform } from './query';

/** Current export format version. Bump + add a migration when shape changes. */
export const CONFIG_VERSION = 1 as const;

/** One react-grid-layout item, kept serialization-compatible with RGL v2. */
export type DashboardLayoutItem = {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
  maxW?: number;
  maxH?: number;
  static?: boolean;
};

export type DashboardConfig = {
  version: typeof CONFIG_VERSION;
  /** ISO timestamp produced with `new Date().toISOString()`. */
  exportedAt: string;
  /**
   * Column fingerprint the export was built against — NOT the data.
   * Used by the import step to diff against the current dataset and
   * propose mappings for missing columns.
   */
  sourceColumns: ColumnMeta[];
  widgets: WidgetConfig[];
  /** Column names the user pinned to the filter bar, in display order. */
  pinnedFilters: string[];
  columnOverrides: ColumnOverrides;
  valueGroupings: Record<string, ColumnTransform>;
  /**
   * RGL positions per zone. Missing keys are allowed — the consumer
   * falls back to `computeZoneLayout` auto-generation.
   */
  layouts: {
    kpi: DashboardLayoutItem[];
    chart: DashboardLayoutItem[];
  };
};
