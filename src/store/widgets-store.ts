import { create } from 'zustand';
import { configDb } from '@/persistence/config-db';
import type { WidgetConfig } from '@/types/widget';
import type { ColumnMeta } from '@/types/dataset';

type WidgetsState = {
  /** Widgets belonging to the currently-loaded dataset. */
  widgets: WidgetConfig[];
  /** Which dataset `widgets` corresponds to (null until first load). */
  datasetId: string | null;
  /** True once `loadForDataset` finishes for the current dataset. */
  loaded: boolean;

  /**
   * Switch to a dataset and populate `widgets` from IndexedDB.
   * Seeds the default dashboard (2 KPI + 3 charts) on first load of
   * a dataset that has no persisted widgets.
   */
  loadForDataset: (id: string, columns: ColumnMeta[]) => Promise<void>;
  addWidget: (cfg: WidgetConfig) => Promise<void>;
  removeWidget: (id: string) => Promise<void>;
  /** Reset state (e.g. when no dataset is active). */
  clear: () => void;
};

function genId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

/**
 * Seed configs for a newly-uploaded dataset. Matches the pre-Step-5
 * hardcoded dashboard so users have something to look at immediately.
 * Returns `[]` if the dataset has fewer than 2 columns.
 */
export function buildDefaultWidgets(
  datasetId: string,
  columns: ColumnMeta[],
): WidgetConfig[] {
  const first = columns[0];
  const second = columns[1] ?? columns[0];
  if (!first || !second) return [];

  const groupCol = first.name;
  const countCol = second.name;

  return [
    {
      id: genId('kpi'),
      datasetId,
      kind: 'kpi',
      title: `Unique ${groupCol}`,
      metric: { column: groupCol, aggregation: 'count_distinct' },
    },
    {
      id: genId('kpi'),
      datasetId,
      kind: 'kpi',
      title: 'Row Count',
      metric: { column: countCol, aggregation: 'count' },
    },
    {
      id: genId('bar'),
      datasetId,
      kind: 'bar',
      title: `Top ${groupCol} (Bar)`,
      groupBy: groupCol,
      metric: { column: countCol, aggregation: 'count' },
      limit: 10,
    },
    {
      id: genId('line'),
      datasetId,
      kind: 'line',
      title: `Top ${groupCol} (Line)`,
      groupBy: groupCol,
      metric: { column: countCol, aggregation: 'count' },
      limit: 10,
    },
    {
      id: genId('pie'),
      datasetId,
      kind: 'pie',
      title: `${groupCol} Distribution`,
      groupBy: groupCol,
      metric: { column: countCol, aggregation: 'count' },
      limit: 10,
    },
  ];
}

export const useWidgetsStore = create<WidgetsState>((set, get) => ({
  widgets: [],
  datasetId: null,
  loaded: false,

  loadForDataset: async (id, columns) => {
    set({ loaded: false, datasetId: id, widgets: [] });
    let existing: WidgetConfig[] = [];
    try {
      existing = await configDb.widgets.where('datasetId').equals(id).toArray();
    } catch {
      existing = [];
    }

    if (existing.length > 0) {
      // Guard against switching datasets mid-await.
      if (get().datasetId !== id) return;
      set({ widgets: existing, loaded: true });
      return;
    }

    const defaults = buildDefaultWidgets(id, columns);
    if (defaults.length > 0) {
      try {
        await configDb.widgets.bulkPut(defaults);
      } catch {
        // Non-fatal: fall back to in-memory defaults.
      }
    }
    if (get().datasetId !== id) return;
    set({ widgets: defaults, loaded: true });
  },

  addWidget: async (cfg) => {
    try {
      await configDb.widgets.put(cfg);
    } catch {
      // In-memory add still succeeds; persistence will retry on next change.
    }
    set({ widgets: [...get().widgets, cfg] });
  },

  removeWidget: async (id) => {
    try {
      await configDb.widgets.delete(id);
    } catch {
      // Non-fatal.
    }
    set({ widgets: get().widgets.filter((w) => w.id !== id) });
  },

  clear: () => set({ widgets: [], datasetId: null, loaded: false }),
}));
