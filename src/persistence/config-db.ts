import Dexie, { type EntityTable } from 'dexie';
import type { WidgetConfig } from '@/types/widget';
import type { ColumnOverrides } from '@/types/dataset';
import type { ColumnTransform } from '@/types/query';

/**
 * Dashboard mode — Phase 9 (D-020). Each (dataset, mode) pair owns its
 * own widgets, layout, and pinned filters. Switching modes swaps the
 * dashboard wholesale; the two never share state.
 */
export type DashboardMode = 'normal' | 'compare';

/** Granularity choices for compare mode (D-020). */
export type CompareGranularity =
  | 'monthly'
  | 'quarterly'
  | 'semiannual'
  | 'yearly';

// ---------------------------------------------------------------------------
// Schema types
// ---------------------------------------------------------------------------

/**
 * Persisted widget layout per dataset + mode, per zone. The PK is a
 * synthetic `key` string (`${datasetId}|${mode}`) introduced in v7
 * because Dexie's typed `EntityTable` only models scalar keys cleanly.
 * Use {@link layoutKey} to derive it.
 */
export type PersistedLayout = {
  /** Primary key. `${datasetId}|${mode}`. */
  key: string;
  datasetId: string;
  mode: DashboardMode;
  /** Serialized react-grid-layout Layouts object (JSON string). */
  layouts: string;
  /** Timestamp of last update. */
  updatedAt: number;
};

/** Build the synthetic PK for layouts / pinned-filter rows (D-020). */
export function layoutKey(datasetId: string, mode: DashboardMode): string {
  return `${datasetId}|${mode}`;
}

/** Generic key-value preferences (theme, locale, etc.). */
export type Preference = {
  /** Preference key (e.g. 'theme'). */
  key: string;
  /** Preference value (serialized as string). */
  value: string;
};

/**
 * Persisted pinned-filter column selection for a dataset + mode. PK is
 * the synthetic `key` (D-020) — same scheme as {@link PersistedLayout}.
 */
export type PinnedFiltersEntry = {
  /** Primary key. `${datasetId}|${mode}`. */
  key: string;
  datasetId: string;
  mode: DashboardMode;
  /** Ordered list of column names the user has pinned as filter slots. */
  columns: string[];
  /** Timestamp of last update. */
  updatedAt: number;
};

/**
 * One side of a comparison. `sub` semantics depend on granularity:
 *   - `monthly`     → 1..12   (month number)
 *   - `quarterly`   → 1..4    (quarter number)
 *   - `semiannual`  → 1..2    (half-year number)
 *   - `yearly`      → undefined (year alone is the period)
 */
export type ComparePeriod = {
  year: number;
  sub?: number;
};

/**
 * Compare-mode configuration per dataset. Only consulted while
 * `mode === 'compare'`. Single row per dataset. Per the user's
 * Phase-9 spec the two periods are picked explicitly (not derived
 * from the dataset's max date) so the comparison is reproducible
 * across reloads and across users sharing the same export.
 */
export type CompareConfigEntry = {
  /** Primary key: dataset id. */
  datasetId: string;
  /** DATE / TIMESTAMP column the comparison is anchored to. */
  dateColumn: string;
  granularity: CompareGranularity;
  periodA: ComparePeriod;
  periodB: ComparePeriod;
  updatedAt: number;
};

/** Persisted manual column-type overrides for a dataset. */
export type ColumnOverridesEntry = {
  /** Primary key: dataset id. */
  datasetId: string;
  /** Column name → override. Empty-object entries are treated as "clear all". */
  overrides: ColumnOverrides;
  /** Timestamp of last update. */
  updatedAt: number;
};

/** Persisted per-column value groupings (synonym maps + numeric bins). */
export type ValueGroupingsEntry = {
  /** Primary key: dataset id. */
  datasetId: string;
  /** Column name → transform. Empty-object entries are treated as "clear all". */
  groupings: Record<string, ColumnTransform>;
  /** Timestamp of last update. */
  updatedAt: number;
};

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------

/**
 * Dexie database for persisting user configs (layout, theme, widgets).
 * Data never leaves the browser. Uses IndexedDB only — no localStorage.
 *
 * v2: layouts split into `kpiLayouts` and `chartLayouts` per zone.
 * v3: adds `widgets` table (user-editable widget configs, Phase 6 Step 5).
 * v4: adds `pinnedFilters` table (user-pinned filter columns, Phase 6).
 * v5: adds `columnOverrides` table (manual column-type overrides, Phase 6).
 * v6: adds `valueGroupings` table (synonym maps + numeric bins, Phase 6).
 * v7: comparison mode (Phase 9, D-020). `kpiLayouts`, `chartLayouts`,
 *     `pinnedFilters` move to a compound `[datasetId+mode]` primary key
 *     and gain a `mode` field. `widgets` rows gain a `mode` field with a
 *     compound `[datasetId+mode]` index for fast per-mode loads. New
 *     `compareConfigs` table holds (date column + granularity) per
 *     dataset. The v7 upgrade walks every existing row and stamps it
 *     with `mode = 'normal'` — no data loss.
 * The legacy `layouts` table was dropped in v2 — v1 data is discarded
 * on upgrade (acceptable: no production data yet; Phase 7 introduces
 * proper migration).
 */
class ConfigDB extends Dexie {
  kpiLayouts!: EntityTable<PersistedLayout, 'key'>;
  chartLayouts!: EntityTable<PersistedLayout, 'key'>;
  preferences!: EntityTable<Preference, 'key'>;
  widgets!: EntityTable<WidgetConfig, 'id'>;
  pinnedFilters!: EntityTable<PinnedFiltersEntry, 'key'>;
  columnOverrides!: EntityTable<ColumnOverridesEntry, 'datasetId'>;
  valueGroupings!: EntityTable<ValueGroupingsEntry, 'datasetId'>;
  compareConfigs!: EntityTable<CompareConfigEntry, 'datasetId'>;

  constructor() {
    super('ExcelToChatsConfigDB');
    this.version(1).stores({
      layouts: 'datasetId',
      preferences: 'key',
    });
    this.version(2).stores({
      layouts: null,
      kpiLayouts: 'datasetId',
      chartLayouts: 'datasetId',
      preferences: 'key',
    });
    this.version(3).stores({
      kpiLayouts: 'datasetId',
      chartLayouts: 'datasetId',
      preferences: 'key',
      widgets: 'id, datasetId',
    });
    this.version(4).stores({
      kpiLayouts: 'datasetId',
      chartLayouts: 'datasetId',
      preferences: 'key',
      widgets: 'id, datasetId',
      pinnedFilters: 'datasetId',
    });
    this.version(5).stores({
      kpiLayouts: 'datasetId',
      chartLayouts: 'datasetId',
      preferences: 'key',
      widgets: 'id, datasetId',
      pinnedFilters: 'datasetId',
      columnOverrides: 'datasetId',
    });
    this.version(6).stores({
      kpiLayouts: 'datasetId',
      chartLayouts: 'datasetId',
      preferences: 'key',
      widgets: 'id, datasetId',
      pinnedFilters: 'datasetId',
      columnOverrides: 'datasetId',
      valueGroupings: 'datasetId',
    });
    // v7 — comparison mode (D-020). Layouts and pinnedFilters move to a
    // synthetic `key` PK; widgets gain a `mode` field with a compound
    // [datasetId+mode] index. The upgrade rewrites every existing row
    // with `mode = 'normal'` so prior dashboards land verbatim in
    // normal mode after the upgrade.
    this.version(7)
      .stores({
        kpiLayouts: 'key, datasetId, [datasetId+mode]',
        chartLayouts: 'key, datasetId, [datasetId+mode]',
        preferences: 'key',
        widgets: 'id, datasetId, [datasetId+mode]',
        pinnedFilters: 'key, datasetId, [datasetId+mode]',
        columnOverrides: 'datasetId',
        valueGroupings: 'datasetId',
        compareConfigs: 'datasetId',
      })
      .upgrade(async (tx) => {
        const stampMode = async (
          name: 'kpiLayouts' | 'chartLayouts' | 'pinnedFilters',
        ): Promise<void> => {
          const rows = await tx.table(name).toArray();
          for (const row of rows) {
            // Pre-v7 PK was `datasetId`; clear it (re-derived via `key`).
            const datasetId = String(row.datasetId);
            const key = layoutKey(datasetId, 'normal');
            await tx.table(name).delete(datasetId);
            await tx.table(name).put({ ...row, key, mode: 'normal' });
          }
        };
        await stampMode('kpiLayouts');
        await stampMode('chartLayouts');
        await stampMode('pinnedFilters');
        await tx
          .table('widgets')
          .toCollection()
          .modify((w: { mode?: DashboardMode }) => {
            if (typeof w.mode !== 'string') w.mode = 'normal';
          });
      });
  }
}

/** Singleton database instance. */
export const configDb = new ConfigDB();

/** Zone identifier used by the persistence hook. */
export type LayoutZone = 'kpi' | 'chart';

/** Resolve the Dexie table for a given zone. */
export function layoutTable(
  zone: LayoutZone,
): EntityTable<PersistedLayout, 'key'> {
  return zone === 'kpi' ? configDb.kpiLayouts : configDb.chartLayouts;
}
