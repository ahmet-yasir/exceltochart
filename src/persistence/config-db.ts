import Dexie, { type EntityTable } from 'dexie';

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
 * Dexie database for persisting user configs (layout, theme, etc.).
 * Data never leaves the browser. Uses IndexedDB only — no localStorage.
 *
 * v2: layouts split into `kpiLayouts` and `chartLayouts` per zone.
 * The legacy `layouts` table is dropped — v1 data is discarded on upgrade
 * (acceptable: no production data yet; Phase 7 introduces proper migration).
 */
class ConfigDB extends Dexie {
  kpiLayouts!: EntityTable<PersistedLayout, 'datasetId'>;
  chartLayouts!: EntityTable<PersistedLayout, 'datasetId'>;
  preferences!: EntityTable<Preference, 'key'>;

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
