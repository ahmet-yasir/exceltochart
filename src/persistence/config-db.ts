import Dexie, { type EntityTable } from 'dexie';
import type { WidgetConfig } from '@/types/widget';

// ---------------------------------------------------------------------------
// Schema types
// ---------------------------------------------------------------------------

/** Persisted widget layout per dataset, per zone. */
export type PersistedLayout = {
  /** Primary key: dataset id. */
  datasetId: string;
  /** Serialized react-grid-layout Layouts object (JSON string). */
  layouts: string;
  /** Timestamp of last update. */
  updatedAt: number;
};

/** Generic key-value preferences (theme, locale, etc.). */
export type Preference = {
  /** Preference key (e.g. 'theme'). */
  key: string;
  /** Preference value (serialized as string). */
  value: string;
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
 * The legacy `layouts` table was dropped in v2 — v1 data is discarded
 * on upgrade (acceptable: no production data yet; Phase 7 introduces
 * proper migration).
 */
class ConfigDB extends Dexie {
  kpiLayouts!: EntityTable<PersistedLayout, 'datasetId'>;
  chartLayouts!: EntityTable<PersistedLayout, 'datasetId'>;
  preferences!: EntityTable<Preference, 'key'>;
  widgets!: EntityTable<WidgetConfig, 'id'>;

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
  }
}

/** Singleton database instance. */
export const configDb = new ConfigDB();

/** Zone identifier used by the persistence hook. */
export type LayoutZone = 'kpi' | 'chart';

/** Resolve the Dexie table for a given zone. */
export function layoutTable(
  zone: LayoutZone,
): EntityTable<PersistedLayout, 'datasetId'> {
  return zone === 'kpi' ? configDb.kpiLayouts : configDb.chartLayouts;
}
