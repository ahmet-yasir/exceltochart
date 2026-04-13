import { create } from 'zustand';
import type { ColumnMeta, DatasetPreview, DatasetStatus } from '@/types/dataset';

/**
 * Per-dataset entry in the registry.
 */
export type DatasetEntry = {
  id: string;
  fileName: string;
  rowCount: number;
  columns: ColumnMeta[];
  preview: DatasetPreview;
};

type DatasetState = {
  /** All loaded datasets, keyed by dataset id. */
  datasets: Map<string, DatasetEntry>;
  /** Currently active dataset id. */
  activeDatasetId: string | null;

  // --- Legacy single-dataset API (Phase 1 compat) ---
  status: DatasetStatus;

  /** Register a loaded dataset and make it active. */
  addDataset: (preview: DatasetPreview, fileName: string) => void;
  /** Switch the active dataset. */
  setActiveDataset: (id: string) => void;
  /** Remove a dataset from the registry. */
  removeDataset: (id: string) => void;
  /** Update lifecycle status (loading/error). */
  setStatus: (next: DatasetStatus) => void;
};

export const useDatasetStore = create<DatasetState>((set) => ({
  datasets: new Map(),
  activeDatasetId: null,
  status: { kind: 'idle' },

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
      };
    }),

  setActiveDataset: (id) =>
    set((state) => {
      const entry = state.datasets.get(id);
      if (!entry) return state;
      return {
        activeDatasetId: id,
        status: { kind: 'ready', preview: entry.preview },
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
      };
    }),

  setStatus: (next) => set({ status: next }),
}));

