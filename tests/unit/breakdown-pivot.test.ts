import { describe, expect, it } from 'vitest';
import { pivotBreakdownRows } from '@/features/breakdown/pivot';

describe('pivotBreakdownRows', () => {
  it('returns one series per breakdown value with aligned data', () => {
    const rows = [
      { date: '2024-01', drug: 'A', metric: 10 },
      { date: '2024-01', drug: 'B', metric: 5 },
      { date: '2024-02', drug: 'A', metric: 20 },
      { date: '2024-02', drug: 'B', metric: 15 },
    ];
    const out = pivotBreakdownRows(rows, 'date', 'drug', 'metric', {
      preserveCategoryOrder: true,
    });
    expect(out.categories).toEqual(['2024-01', '2024-02']);
    expect(out.series).toEqual([
      { name: 'A', data: [10, 20] },
      { name: 'B', data: [5, 15] },
    ]);
  });

  it('caps series to breakdownLimit by total metric descending', () => {
    const rows = [
      { x: 'p', g: 'low', metric: 1 },
      { x: 'p', g: 'mid', metric: 50 },
      { x: 'p', g: 'high', metric: 100 },
    ];
    const out = pivotBreakdownRows(rows, 'x', 'g', 'metric', {
      breakdownLimit: 2,
    });
    expect(out.series.map((s) => s.name)).toEqual(['high', 'mid']);
  });

  it('defaults missing cells to zero', () => {
    const rows = [
      { x: 'jan', g: 'A', metric: 10 },
      // (jan, B) is missing
      { x: 'feb', g: 'B', metric: 20 },
    ];
    const out = pivotBreakdownRows(rows, 'x', 'g', 'metric', {
      preserveCategoryOrder: true,
    });
    expect(out.series).toEqual([
      // Order: A (10) then B (20)? B has 20 > 10 → B first.
      { name: 'B', data: [0, 20] },
      { name: 'A', data: [10, 0] },
    ]);
  });

  it('sorts non-time categories by total metric descending', () => {
    const rows = [
      { city: 'X', cat: 'a', metric: 10 },
      { city: 'Y', cat: 'a', metric: 50 },
      { city: 'X', cat: 'b', metric: 5 },
      { city: 'Y', cat: 'b', metric: 25 },
    ];
    const out = pivotBreakdownRows(rows, 'city', 'cat', 'metric');
    // Y totals 75, X totals 15 → Y first.
    expect(out.categories).toEqual(['Y', 'X']);
  });

  it('preserves first-seen category order when preserveCategoryOrder is true', () => {
    const rows = [
      { d: '2024-03', s: 'A', metric: 1 },
      { d: '2024-01', s: 'A', metric: 100 },
      { d: '2024-02', s: 'A', metric: 50 },
    ];
    const out = pivotBreakdownRows(rows, 'd', 's', 'metric', {
      preserveCategoryOrder: true,
    });
    expect(out.categories).toEqual(['2024-03', '2024-01', '2024-02']);
  });

  it('normalises Date instances on the primary axis so identical days collapse', () => {
    const day1 = new Date(Date.UTC(2024, 0, 1));
    const day1Again = new Date(Date.UTC(2024, 0, 1));
    const rows = [
      { d: day1, s: 'A', metric: 10 },
      { d: day1Again, s: 'A', metric: 20 },
    ];
    const out = pivotBreakdownRows(rows, 'd', 's', 'metric', {
      preserveCategoryOrder: true,
    });
    // Two rows with the same Date should collapse into one category.
    expect(out.categories).toHaveLength(1);
    expect(out.series[0]!.data).toEqual([30]);
  });

  it('returns empty pivot for empty input', () => {
    expect(pivotBreakdownRows([], 'x', 'y', 'm')).toEqual({
      categories: [],
      series: [],
    });
  });
});
