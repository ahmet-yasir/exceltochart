import { create } from 'zustand';
import type {
  ColumnMeta,
  ColumnOverrides,
  DatasetPreview,
  DatasetStatus,
} from '@/types/dataset';
import type { ColumnTransform, FilterExpression } from '@/types/query';
import type { ColumnProfile } from '@/engine/profiler';
import { configDb } from '@/persistence/config-db';

const DASHBOARD_NAME_KEY_PREFIX = 'dashboardName:';

/** Strip the file extension off a filename to get a sensible default name. */
export function defaultDashboardName(fileName: string): string {
  return fileName.replace(/\.[^.]+$/, '') || fileName;
}

/** Resolve the effective name: user-set value, otherwise the file basename. */
export function effectiveDashboardName(entry: {
  dashboardName?: string;
  fileName: string;
}): string {
  const trimmed = entry.dashboardName?.trim();
  return trimmed && trimmed.length > 0
    ? trimmed
    : defaultDashboardName(entry.fileName);
}

/**
 * Per-dataset entry in the registry.
 */
export type DatasetEntry = {
  id: string;
  fileName: string;
  rowCount: number;
  columns: ColumnMeta[];
  preview: DatasetPreview;
  /** Result of `profileDataset` — populated asynchronously after upload. */
  profile?: ColumnProfile[];
  /** Manual column-type overrides applied on top of auto-detection. */
  overrides?: ColumnOverrides;
  /** Per-column value transforms (synonym maps + numeric bins). */
  valueGroupings?: Record<string, ColumnTransform>;
  /**
   * User-editable dashboard label. Defaults to the file basename on
   * upload (set in `addDataset`). Surfaces in the page header and
   * drives export filenames (Excel / JSON / PDF). Persisted via the
   * Dexie preferences table under the key `dashboardName:${id}`.
   */
  dashboardName?: string;
};

type DatasetState = {
  /** All loaded datasets, keyed by dataset id. */
  datasets: Map<string, DatasetEntry>;
  /** Currently active dataset id. */
  activeDatasetId: string | null;

  // --- Legacy single-dataset API (Phase 1 compat) ---
  status: DatasetStatus;

  // --- Global filters (Phase 4) ---
  /** Active filters applied to all widgets. */
  filters: FilterExpression[];
  /** Drill-down history stack for undo/breadcrumb. */
  drilldownHistory: FilterExpression[][];

  /** Register a loaded dataset and make it active. */
  addDataset: (preview: DatasetPreview, fileName: string) => void;
  /** Switch the active dataset. */
  setActiveDataset: (id: string) => void;
  /** Remove a dataset from the registry. */
  removeDataset: (id: string) => void;
  /**
   * Wipe every dataset, filter, and drill-down state from the in-memory
   * store. Disk-side cleanup (Dexie tables, DuckDB tables in OPFS) is
   * the caller's responsibility — see `clearAllStorage` in `lib/clear-all`.
   */
  clearAll: () => void;
  /** Attach (or update) a column profile on an existing dataset. */
  setDatasetProfile: (id: string, profile: ColumnProfile[]) => void;
  /**
   * Replace dataset metadata after a typed-view rebuild. Updates columns,
   * preview, and overrides in one pass; clears stale profile so the UI
   * re-requests it.
   */
  applyOverrides: (
    id: string,
    preview: DatasetPreview,
    overrides: ColumnOverrides,
  ) => void;
  /**
   * Replace the per-column value groupings (synonym maps + numeric bins).
   * Because transforms are applied query-time, no view rebuild is needed —
   * we just update the store and invalidate any cached query results
   * upstream. Pass an empty object to clear all groupings.
   */
  setValueGroupings: (
    id: string,
    groupings: Record<string, ColumnTransform>,
  ) => void;
  /** Update lifecycle status (loading/error). */
  setStatus: (next: DatasetStatus) => void;
  /**
   * Update the user-facing dashboard name for a dataset. Empty / whitespace-
   * only strings reset the entry's name (callers fall back to the file
   * basename). Persistence is fire-and-forget through the preferences table
   * so a Dexie hiccup never blocks the UI.
   */
  setDashboardName: (id: string, name: string) => void;

  // --- Filter actions ---
  /** Add a filter. Same-column drill-down filters are merged with OR via 'in'. */
  addFilter: (filter: FilterExpression) => void;
  /** Remove a specific filter by column + value identity. */
  removeFilter: (column: string, value: FilterExpression['value']) => void;
  /** Clear all filters and reset drill-down history. */
  clearFilters: () => void;
  /** Undo the last drill-down step. */
  undoDrilldown: () => void;
};

export const useDatasetStore = create<DatasetState>((set) => ({
  datasets: new Map(),
  activeDatasetId: null,
  status: { kind: 'idle' },
  filters: [],
  drilldownHistory: [],

  addDataset: (preview, fileName) =>
    set((state) => {
      const entry: DatasetEntry = {
        id: preview.datasetId,
        fileName,
        rowCount: preview.rowCount,
        columns: preview.columns,
        preview,
      };
      const next = new Map(state.datasets);
      next.set(entry.id, entry);
      return {
        datasets: next,
        activeDatasetId: entry.id,
        status: { kind: 'ready', preview },
        // Reset filters when a new dataset is loaded
        filters: [],
        drilldownHistory: [],
      };
    }),

  setActiveDataset: (id) =>
    set((state) => {
      const entry = state.datasets.get(id);
      if (!entry) return state;
      return {
        activeDatasetId: id,
        status: { kind: 'ready', preview: entry.preview },
        filters: [],
        drilldownHistory: [],
      };
    }),

  removeDataset: (id) =>
    set((state) => {
      const next = new Map(state.datasets);
      next.delete(id);
      const newActive = state.activeDatasetId === id
        ? (next.keys().next().value as string | undefined) ?? null
        : state.activeDatasetId;
      const newEntry = newActive ? next.get(newActive) : undefined;
      return {
        datasets: next,
        activeDatasetId: newActive,
        status: newEntry
          ? { kind: 'ready', preview: newEntry.preview }
          : { kind: 'idle' },
        ...(state.activeDatasetId === id
          ? { filters: [], drilldownHistory: [] }
          : {}),
      };
    }),

  clearAll: () =>
    set({
      datasets: new Map(),
      activeDatasetId: null,
      status: { kind: 'idle' },
      filters: [],
      drilldownHistory: [],
    }),

  setDatasetProfile: (id, profile) =>
    set((state) => {
      const existing = state.datasets.get(id);
      if (!existing) return state;
      const next = new Map(state.datasets);
      next.set(id, { ...existing, profile });
      return { datasets: next };
    }),

  applyOverrides: (id, preview, overrides) =>
    set((state) => {
      const existing = state.datasets.get(id);
      if (!existing) return state;
      const next = new Map(state.datasets);
      const hasOverrides = Object.keys(overrides).length > 0;

      // Spread `existing` so unrelated fields (notably `dashboardName`)
      // survive the rebuild — the previous literal-only construction
      // accidentally dropped any field outside its hard-coded list.
      // Then explicitly drop the fields whose values no longer make
      // sense after a column re-type:
      //   - `profile`: stale; the UI re-requests it from the worker.
      //   - `valueGroupings`: a synonym map built on VARCHAR can't be
      //     reused on a DATE / DOUBLE column. Keys would silently
      //     no-op against the new type.
      const updated: DatasetEntry = {
        ...existing,
        columns: preview.columns,
        rowCount: preview.rowCount,
        preview,
      };
      if (hasOverrides) updated.overrides = overrides;
      else delete updated.overrides;
      delete updated.profile;
      delete updated.valueGroupings;

      next.set(id, updated);
      // Column types may have changed — previously-valid drill-down
      // chips could now reference a re-typed column. Clear filters
      // to stay safe.
      return {
        datasets: next,
        status: { kind: 'ready', preview },
        filters: [],
        drilldownHistory: [],
      };
    }),

  setValueGroupings: (id, groupings) =>
    set((state) => {
      const existing = state.datasets.get(id);
      if (!existing) return state;
      const next = new Map(state.datasets);
      const hasGroupings = Object.keys(groupings).length > 0;
      const {
        valueGroupings: _prevGroupings,
        ...rest
      } = existing;
      void _prevGroupings;
      const updated: DatasetEntry = hasGroupings
        ? { ...rest, valueGroupings: groupings }
        : rest;
      next.set(id, updated);
      return { datasets: next };
    }),

  setStatus: (next) => set({ status: next }),

  setDashboardName: (id, name) =>
    set((state) => {
      const existing = state.datasets.get(id);
      if (!existing) return state;
      const trimmed = name.trim();
      const next = new Map(state.datasets);
      const { dashboardName: _drop, ...rest } = existing;
      void _drop;
      const updated: DatasetEntry =
        trimmed.length > 0
          ? { ...rest, dashboardName: trimmed }
          : rest;
      next.set(id, updated);
      // Fire-and-forget persistence — never block the UI on Dexie.
      const key = `${DASHBOARD_NAME_KEY_PREFIX}${id}`;
      void configDb.preferences.put({ key, value: trimmed });
      return { datasets: next };
    }),

  addFilter: (filter) =>
    set((state) => {
      const isDrilldown = filter.source === 'drilldown';
      // Save current filters to history before drill-down
      const nextHistory = isDrilldown
        ? [...state.drilldownHistory, state.filters]
        : state.drilldownHistory;

      // Cross-filter: same column + 'eq' drill-downs merge into 'in'
      if (isDrilldown && filter.operator === 'eq') {
        const existing = state.filters.find(
          (f) => f.column === filter.column && f.source === 'drilldown',
        );
        if (existing) {
          // Merge values into an 'in' filter
          const existingValues =
            existing.operator === 'in'
              ? (existing.value as Array<string | number>)
              : [existing.value as string | number];
          const newVal = filter.value as string | number;
          if (existingValues.includes(newVal)) return state; // already present
          const merged: FilterExpression = {
            column: filter.column,
            operator: 'in',
            value: [...existingValues, newVal],
            source: 'drilldown',
          };
          return {
            filters: state.filters.map((f) =>
              f === existing ? merged : f,
            ),
            drilldownHistory: nextHistory,
          };
        }
      }

      return {
        filters: [...state.filters, filter],
        drilldownHistory: nextHistory,
      };
    }),

  removeFilter: (column, value) =>
    set((state) => {
      const nextFilters = state.filters.filter((f) => {
        if (f.column !== column) return true;
        // Match by serialized value for reliable comparison
        return JSON.stringify(f.value) !== JSON.stringify(value);
      });
      return { filters: nextFilters };
    }),

  clearFilters: () => set({ filters: [], drilldownHistory: [] }),

  undoDrilldown: () =>
    set((state) => {
      if (state.drilldownHistory.length === 0) return state;
      const prev = state.drilldownHistory[state.drilldownHistory.length - 1]!;
      return {
        filters: prev,
        drilldownHistory: state.drilldownHistory.slice(0, -1),
      };
    }),
}));

