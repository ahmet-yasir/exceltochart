import { create } from 'zustand';
import type { DatasetStatus } from '@/types/dataset';

/**
 * Dataset lifecycle store. In Phase 1 only tracks a single dataset status.
 * Phase 2 will expand this into a registry keyed by datasetId.
 */
type DatasetState = {
  status: DatasetStatus;
  setStatus: (next: DatasetStatus) => void;
};

export const useDatasetStore = create<DatasetState>((set) => ({
  status: { kind: 'idle' },
  setStatus: (next) => set({ status: next }),
}));
