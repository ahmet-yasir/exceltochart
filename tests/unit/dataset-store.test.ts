import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useDatasetStore } from '@/store/dataset-store';
import { useFiltersStore } from '@/store/filters-store';
import type { DatasetPreview } from '@/types/dataset';
import type { ColumnTransform } from '@/types/query';
import type { ColumnProfile } from '@/engine/profiler';

/**
 * Targeted coverage for `applyOverrides` after R-16: the function had
 * a JSDoc/code mismatch where the inline construction silently dropped
 * any field outside its hard-coded literal (including the user's
 * `dashboardName`). The fix spreads the existing entry and explicitly
 * deletes the fields whose values are invalidated by a column re-type.
 */

function makePreview(overrides?: Partial<DatasetPreview>): DatasetPreview {
  return {
    datasetId: 'ds1',
    rowCount: 3,
    columns: [
      { name: 'a', sqlType: 'VARCHAR' },
      { name: 'b', sqlType: 'INTEGER' },
    ],
    rows: [],
    ...overrides,
  };
}

describe('dataset-store.applyOverrides', () => {
  beforeEach(() => {
    useDatasetStore.setState({
      datasets: new Map(),
      activeDatasetId: null,
      status: { kind: 'idle' },
    });
    useFiltersStore.getState().reset();
  });

  it('is a no-op when the dataset id is unknown', () => {
    const before = useDatasetStore.getState();
    useDatasetStore.getState().applyOverrides('missing', makePreview(), {});
    expect(useDatasetStore.getState()).toBe(before);
  });

  it('updates columns / rowCount / preview and sets overrides when non-empty', () => {
    useDatasetStore.getState().addDataset(makePreview(), 'orig.csv');
    const newPreview = makePreview({
      rowCount: 7,
      columns: [
        { name: 'a', sqlType: 'DATE' },
        { name: 'b', sqlType: 'DOUBLE' },
      ],
    });
    useDatasetStore.getState().applyOverrides('ds1', newPreview, {
      a: { type: 'date', dateFormat: 'iso' },
    });
    const entry = useDatasetStore.getState().datasets.get('ds1')!;
    expect(entry.rowCount).toBe(7);
    expect(entry.columns[0]?.sqlType).toBe('DATE');
    expect(entry.preview).toBe(newPreview);
    expect(entry.overrides).toEqual({ a: { type: 'date', dateFormat: 'iso' } });
  });

  it('drops overrides when called with an empty object', () => {
    useDatasetStore.getState().addDataset(makePreview(), 'orig.csv');
    // Seed an override first.
    useDatasetStore.getState().applyOverrides('ds1', makePreview(), {
      a: { type: 'numeric' },
    });
    expect(useDatasetStore.getState().datasets.get('ds1')?.overrides).toBeDefined();

    // Now clear it.
    useDatasetStore.getState().applyOverrides('ds1', makePreview(), {});
    expect(useDatasetStore.getState().datasets.get('ds1')?.overrides).toBeUndefined();
  });

  it('preserves `dashboardName` across a re-type', () => {
    useDatasetStore.getState().addDataset(makePreview(), 'orig.csv');
    useDatasetStore.getState().setDashboardName('ds1', 'Q1 Sales Report');
    expect(useDatasetStore.getState().datasets.get('ds1')?.dashboardName).toBe(
      'Q1 Sales Report',
    );
    useDatasetStore.getState().applyOverrides('ds1', makePreview(), {
      b: { type: 'numeric' },
    });
    expect(useDatasetStore.getState().datasets.get('ds1')?.dashboardName).toBe(
      'Q1 Sales Report',
    );
  });

  it('drops the stale profile so the UI re-requests it', () => {
    useDatasetStore.getState().addDataset(makePreview(), 'orig.csv');
    const profile: ColumnProfile[] = [
      {
        name: 'a',
        sqlType: 'VARCHAR',
        nullRatio: 0,
        distinctCount: 3,
        sampleCount: 3,
        sampleValues: ['x', 'y', 'z'],
      },
    ];
    useDatasetStore.getState().setDatasetProfile('ds1', profile);
    expect(useDatasetStore.getState().datasets.get('ds1')?.profile).toBe(profile);

    useDatasetStore.getState().applyOverrides('ds1', makePreview(), {});
    expect(useDatasetStore.getState().datasets.get('ds1')?.profile).toBeUndefined();
  });

  it('drops valueGroupings on re-type (column type may no longer support the transform)', () => {
    useDatasetStore.getState().addDataset(makePreview(), 'orig.csv');
    const groupings: Record<string, ColumnTransform> = {
      a: {
        kind: 'map',
        column: 'a',
        mapping: { ist: 'Istanbul' },
        fallback: 'as_is',
      },
    };
    useDatasetStore.getState().setValueGroupings('ds1', groupings);
    expect(useDatasetStore.getState().datasets.get('ds1')?.valueGroupings).toBe(
      groupings,
    );

    useDatasetStore.getState().applyOverrides('ds1', makePreview(), {});
    expect(
      useDatasetStore.getState().datasets.get('ds1')?.valueGroupings,
    ).toBeUndefined();
  });

  it('clears filters and drilldown history via filters-store (chips may reference a re-typed column)', () => {
    useDatasetStore.getState().addDataset(makePreview(), 'orig.csv');
    useFiltersStore.getState().addFilter({
      column: 'a',
      operator: 'eq',
      value: 'x',
    });
    useFiltersStore.getState().addFilter({
      column: 'b',
      operator: 'eq',
      value: 'y',
      source: 'drilldown',
    });
    expect(useFiltersStore.getState().filters).toHaveLength(2);
    expect(useFiltersStore.getState().drilldownHistory).toHaveLength(1);

    useDatasetStore.getState().applyOverrides('ds1', makePreview(), {});
    expect(useFiltersStore.getState().filters).toEqual([]);
    expect(useFiltersStore.getState().drilldownHistory).toEqual([]);
  });

  it('keeps the dataset status in sync with the new preview', () => {
    useDatasetStore.getState().addDataset(makePreview(), 'orig.csv');
    const newPreview = makePreview({ rowCount: 99 });
    useDatasetStore.getState().applyOverrides('ds1', newPreview, {});
    const status = useDatasetStore.getState().status;
    expect(status.kind).toBe('ready');
    if (status.kind === 'ready') {
      expect(status.preview).toBe(newPreview);
    }
  });
});

// Silence Dexie's debug noise that fires when setDashboardName persists
// via configDb.preferences.put — fake-indexeddb handles it but the
// store doesn't await.
vi.mock('console', () => ({ warn: () => {}, error: () => {} }));
