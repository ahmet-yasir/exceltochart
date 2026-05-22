import { describe, it, expect, beforeEach } from 'vitest';
import { useFiltersStore } from '@/store/filters-store';
import { mergeDrilldown } from '@/lib/merge-drilldown';
import type { FilterExpression } from '@/types/query';

/**
 * Coverage for the filters slice extracted from dataset-store (R-8):
 * pure mergeDrilldown helper plus the zustand store wiring.
 */

describe('mergeDrilldown', () => {
  it('merges an eq drilldown into an existing eq into an in filter', () => {
    const existing: FilterExpression = {
      column: 'city',
      operator: 'eq',
      value: 'ist',
      source: 'drilldown',
    };
    const next: FilterExpression = {
      column: 'city',
      operator: 'eq',
      value: 'ank',
      source: 'drilldown',
    };
    expect(mergeDrilldown(existing, next)).toEqual({
      column: 'city',
      operator: 'in',
      value: ['ist', 'ank'],
      source: 'drilldown',
    });
  });

  it('appends to an existing in drilldown', () => {
    const existing: FilterExpression = {
      column: 'city',
      operator: 'in',
      value: ['ist', 'ank'],
      source: 'drilldown',
    };
    const next: FilterExpression = {
      column: 'city',
      operator: 'eq',
      value: 'izm',
      source: 'drilldown',
    };
    expect(mergeDrilldown(existing, next)).toEqual({
      column: 'city',
      operator: 'in',
      value: ['ist', 'ank', 'izm'],
      source: 'drilldown',
    });
  });

  it('returns null when the new value is already present', () => {
    const existing: FilterExpression = {
      column: 'city',
      operator: 'in',
      value: ['ist', 'ank'],
      source: 'drilldown',
    };
    const next: FilterExpression = {
      column: 'city',
      operator: 'eq',
      value: 'ank',
      source: 'drilldown',
    };
    expect(mergeDrilldown(existing, next)).toBeNull();
  });
});

describe('useFiltersStore', () => {
  beforeEach(() => {
    useFiltersStore.getState().reset();
  });

  it('addFilter appends a manual filter and leaves history empty', () => {
    useFiltersStore.getState().addFilter({
      column: 'city',
      operator: 'eq',
      value: 'ist',
    });
    expect(useFiltersStore.getState().filters).toHaveLength(1);
    expect(useFiltersStore.getState().drilldownHistory).toHaveLength(0);
  });

  it('addFilter pushes drilldown history before adding a drilldown filter', () => {
    useFiltersStore.getState().addFilter({
      column: 'city',
      operator: 'eq',
      value: 'ist',
    });
    useFiltersStore.getState().addFilter({
      column: 'product',
      operator: 'eq',
      value: 'p1',
      source: 'drilldown',
    });
    expect(useFiltersStore.getState().filters).toHaveLength(2);
    expect(useFiltersStore.getState().drilldownHistory).toHaveLength(1);
  });

  it('addFilter merges same-column drilldown eq filters into an in filter', () => {
    useFiltersStore.getState().addFilter({
      column: 'city',
      operator: 'eq',
      value: 'ist',
      source: 'drilldown',
    });
    useFiltersStore.getState().addFilter({
      column: 'city',
      operator: 'eq',
      value: 'ank',
      source: 'drilldown',
    });
    const filters = useFiltersStore.getState().filters;
    expect(filters).toHaveLength(1);
    expect(filters[0]).toMatchObject({
      column: 'city',
      operator: 'in',
      value: ['ist', 'ank'],
    });
  });

  it('addFilter is a no-op when merging an already-present value', () => {
    useFiltersStore.getState().addFilter({
      column: 'city',
      operator: 'eq',
      value: 'ist',
      source: 'drilldown',
    });
    const beforeHistoryLen = useFiltersStore.getState().drilldownHistory.length;
    useFiltersStore.getState().addFilter({
      column: 'city',
      operator: 'eq',
      value: 'ist',
      source: 'drilldown',
    });
    expect(useFiltersStore.getState().filters).toHaveLength(1);
    expect(useFiltersStore.getState().drilldownHistory.length).toBe(
      beforeHistoryLen,
    );
  });

  it('removeFilter matches by column + serialized value', () => {
    useFiltersStore.getState().addFilter({
      column: 'city',
      operator: 'in',
      value: ['ist', 'ank'],
    });
    useFiltersStore.getState().addFilter({
      column: 'product',
      operator: 'eq',
      value: 'p1',
    });
    useFiltersStore.getState().removeFilter('city', ['ist', 'ank']);
    expect(useFiltersStore.getState().filters).toHaveLength(1);
    expect(useFiltersStore.getState().filters[0]?.column).toBe('product');
  });

  it('clearFilters wipes both filters and drilldown history', () => {
    useFiltersStore.getState().addFilter({
      column: 'a',
      operator: 'eq',
      value: 1,
    });
    useFiltersStore.getState().addFilter({
      column: 'b',
      operator: 'eq',
      value: 2,
      source: 'drilldown',
    });
    useFiltersStore.getState().clearFilters();
    expect(useFiltersStore.getState().filters).toEqual([]);
    expect(useFiltersStore.getState().drilldownHistory).toEqual([]);
  });

  it('undoDrilldown restores the previous filter snapshot', () => {
    useFiltersStore.getState().addFilter({
      column: 'city',
      operator: 'eq',
      value: 'ist',
    });
    useFiltersStore.getState().addFilter({
      column: 'product',
      operator: 'eq',
      value: 'p1',
      source: 'drilldown',
    });
    expect(useFiltersStore.getState().filters).toHaveLength(2);

    useFiltersStore.getState().undoDrilldown();
    const filters = useFiltersStore.getState().filters;
    expect(filters).toHaveLength(1);
    expect(filters[0]?.column).toBe('city');
    expect(useFiltersStore.getState().drilldownHistory).toHaveLength(0);
  });

  it('undoDrilldown is a no-op when history is empty', () => {
    useFiltersStore.getState().addFilter({
      column: 'city',
      operator: 'eq',
      value: 'ist',
    });
    const before = useFiltersStore.getState().filters;
    useFiltersStore.getState().undoDrilldown();
    expect(useFiltersStore.getState().filters).toEqual(before);
  });
});
