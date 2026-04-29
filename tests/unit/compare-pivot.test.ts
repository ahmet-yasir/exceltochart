import { describe, it, expect } from 'vitest';
import { pivotCompareRows, summarizeCompareKpi } from '@/features/compare/pivot';

describe('pivotCompareRows', () => {
  it('aligns A and B values per category', () => {
    const result = pivotCompareRows(
      [
        { __period__: 'A', region: 'EU', metric: 1000 },
        { __period__: 'A', region: 'US', metric: 2000 },
        { __period__: 'B', region: 'EU', metric: 800 },
        { __period__: 'B', region: 'US', metric: 1900 },
      ],
      'region',
      'metric',
    );
    expect(result.categories).toEqual(['EU', 'US']);
    expect(result.seriesA).toEqual([1000, 2000]);
    expect(result.seriesB).toEqual([800, 1900]);
  });

  it('keeps source-order categories from the first time each appears', () => {
    const result = pivotCompareRows(
      [
        { __period__: 'A', region: 'TR', metric: 5 },
        { __period__: 'B', region: 'EU', metric: 8 },
        { __period__: 'A', region: 'EU', metric: 7 },
        { __period__: 'B', region: 'TR', metric: 3 },
      ],
      'region',
      'metric',
    );
    expect(result.categories).toEqual(['TR', 'EU']);
    expect(result.seriesA).toEqual([5, 7]);
    expect(result.seriesB).toEqual([3, 8]);
  });

  it('fills missing cells with 0', () => {
    const result = pivotCompareRows(
      [
        { __period__: 'A', region: 'EU', metric: 1000 },
        { __period__: 'B', region: 'US', metric: 1900 },
      ],
      'region',
      'metric',
    );
    expect(result.seriesA).toEqual([1000, 0]);
    expect(result.seriesB).toEqual([0, 1900]);
  });

  it('coerces bigint and string metric values to number', () => {
    const result = pivotCompareRows(
      [
        { __period__: 'A', region: 'EU', metric: BigInt(1000) },
        { __period__: 'B', region: 'EU', metric: '800' },
      ],
      'region',
      'metric',
    );
    expect(result.seriesA).toEqual([1000]);
    expect(result.seriesB).toEqual([800]);
  });
});

describe('summarizeCompareKpi', () => {
  it('returns valueA, valueB, delta and percent', () => {
    const r = summarizeCompareKpi(
      [
        { __period__: 'A', metric: 1200 },
        { __period__: 'B', metric: 1000 },
      ],
      'metric',
    );
    expect(r).toEqual({ valueA: 1200, valueB: 1000, delta: 200, percent: 0.2 });
  });

  it('returns negative delta for declines', () => {
    const r = summarizeCompareKpi(
      [
        { __period__: 'A', metric: 800 },
        { __period__: 'B', metric: 1000 },
      ],
      'metric',
    );
    expect(r.delta).toBe(-200);
    expect(r.percent).toBeCloseTo(-0.2);
  });

  it('returns null percent when B is zero (avoids divide-by-zero)', () => {
    const r = summarizeCompareKpi(
      [
        { __period__: 'A', metric: 100 },
        { __period__: 'B', metric: 0 },
      ],
      'metric',
    );
    expect(r.delta).toBe(100);
    expect(r.percent).toBeNull();
  });

  it('returns null delta when one period is missing entirely', () => {
    const r = summarizeCompareKpi(
      [{ __period__: 'A', metric: 100 }],
      'metric',
    );
    expect(r.valueA).toBe(100);
    expect(r.valueB).toBeNull();
    expect(r.delta).toBeNull();
    expect(r.percent).toBeNull();
  });
});
