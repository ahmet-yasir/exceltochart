import Dexie, { type EntityTable } from 'dexie';

// ---------------------------------------------------------------------------
// Schema types
// ---------------------------------------------------------------------------

/** Persisted widget layout per dataset. */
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
 */
class ConfigDB extends Dexie {
  layouts!: EntityTable<PersistedLayout, 'datasetId'>;
  preferences!: EntityTable<Preference, 'key'>;

  constructor() {
    super('ExcelToChatsConfigDB');
    this.version(1).stores({
      layouts: 'datasetId',
      preferences: 'key',
    });
  }
}

/** Singleton database instance. */
export const configDb = new ConfigDB();
