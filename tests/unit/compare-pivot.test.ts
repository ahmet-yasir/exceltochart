import { describe, it, expect } from 'vitest';
import {
  buildCompareDeltas,
  pivotCompareRows,
  summarizeCompareKpi,
  truncatePivot,
} from '@/features/compare/pivot';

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

  it('normalises Date category keys to YYYY-MM-DD ISO strings', () => {
    // Mirrors the DuckDB-WASM path where DATE columns arrive as Date
    // instances. Without normalisation, String(date) emits the
    // Date.toString() form ("Tue Jul 02 2024 …") which downstream axis
    // formatters can't parse — the chart shows the raw garbage label
    // instead of the expected DD.MM.YYYY.
    const result = pivotCompareRows(
      [
        { __period__: 'A', day: new Date(Date.UTC(2024, 6, 2)), metric: 5 },
        { __period__: 'B', day: new Date(Date.UTC(2024, 6, 2)), metric: 3 },
      ],
      'day',
      'metric',
    );
    expect(result.categories).toEqual(['2024-07-02']);
    expect(result.seriesA).toEqual([5]);
    expect(result.seriesB).toEqual([3]);
  });

  it('normalises epoch-ms numbers to YYYY-MM-DD ISO strings', () => {
    // Compare-mode SQL with the period-shift CASE expression had its
    // Arrow encoding land on the JS side as numeric epoch-ms instead of
    // a Date instance. Without epoch handling here the pivot would
    // bake "1656896000000" into the chart axis label.
    const epoch = Date.UTC(2024, 6, 2); // 2024-07-02 in ms-since-epoch
    const result = pivotCompareRows(
      [
        { __period__: 'A', day: epoch, metric: 5 },
        { __period__: 'B', day: epoch, metric: 3 },
      ],
      'day',
      'metric',
    );
    expect(result.categories).toEqual(['2024-07-02']);
    expect(result.seriesA).toEqual([5]);
    expect(result.seriesB).toEqual([3]);
  });

  it('normalises bigint epoch-ms category keys to YYYY-MM-DD', () => {
    // Some DuckDB-WASM builds surface DATE columns as bigint
    // microseconds; `executeQueryInner` converts them to number via
    // `Number(bigint)`. Test the bigint path directly to lock the
    // contract even if that worker-side coercion ever changes.
    const epoch = BigInt(Date.UTC(2024, 6, 2));
    const result = pivotCompareRows(
      [
        { __period__: 'A', day: epoch, metric: 5 },
        { __period__: 'B', day: epoch, metric: 3 },
      ],
      'day',
      'metric',
    );
    expect(result.categories).toEqual(['2024-07-02']);
  });

  it('leaves small numeric category keys untouched (sale-amount style)', () => {
    // Sanity floor: anything below 1e11 (≈ year 1973 in ms-since-epoch)
    // is treated as a plain numeric category, not a date.
    const result = pivotCompareRows(
      [
        { __period__: 'A', tier: 1, metric: 5 },
        { __period__: 'A', tier: 2, metric: 7 },
        { __period__: 'B', tier: 1, metric: 4 },
      ],
      'tier',
      'metric',
    );
    expect(result.categories).toEqual(['1', '2']);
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

describe('buildCompareDeltas', () => {
  function pivot(
    rows: Array<Record<string, unknown>>,
    groupBy = 'region',
    metric = 'metric',
  ): ReturnType<typeof pivotCompareRows> {
    return pivotCompareRows(rows, groupBy, metric);
  }

  it('returns rows sorted by signed delta descending', () => {
    const r = buildCompareDeltas(
      pivot([
        { __period__: 'A', region: 'EU', metric: 1200 },
        { __period__: 'B', region: 'EU', metric: 1000 }, // delta +200
        { __period__: 'A', region: 'US', metric: 800 },
        { __period__: 'B', region: 'US', metric: 1000 }, // delta -200
        { __period__: 'A', region: 'TR', metric: 900 },
        { __period__: 'B', region: 'TR', metric: 600 }, // delta +300
      ]),
    );
    expect(r.map((d) => d.category)).toEqual(['TR', 'EU', 'US']);
    expect(r.map((d) => d.delta)).toEqual([300, 200, -200]);
  });

  it('computes percent against B; null when B is zero', () => {
    const r = buildCompareDeltas(
      pivot([
        { __period__: 'A', region: 'NEW', metric: 100 },
        // B missing → seriesB = 0 → percent null
        { __period__: 'A', region: 'OLD', metric: 120 },
        { __period__: 'B', region: 'OLD', metric: 100 },
      ]),
    );
    const newRow = r.find((d) => d.category === 'NEW')!;
    const oldRow = r.find((d) => d.category === 'OLD')!;
    expect(newRow.percent).toBeNull();
    expect(oldRow.percent).toBeCloseTo(0.2);
  });

  it('produces zero rows for an empty pivot', () => {
    expect(buildCompareDeltas(pivot([]))).toEqual([]);
  });
});

describe('truncatePivot', () => {
  function build(
    rows: Array<Record<string, unknown>>,
    groupBy = 'region',
  ): ReturnType<typeof pivotCompareRows> {
    return pivotCompareRows(rows, groupBy, 'metric');
  }

  it('returns the original pivot when limit is 0 (unlimited)', () => {
    const p = build([
      { __period__: 'A', region: 'EU', metric: 10 },
      { __period__: 'A', region: 'US', metric: 20 },
    ]);
    expect(truncatePivot(p, 0)).toBe(p);
  });

  it('returns the original pivot when fewer categories than the limit', () => {
    const p = build([
      { __period__: 'A', region: 'EU', metric: 10 },
      { __period__: 'A', region: 'US', metric: 20 },
    ]);
    expect(truncatePivot(p, 5)).toBe(p);
  });

  it('keeps the top-N by combined A+B sum and re-sorts in source order', () => {
    const p = build([
      // jan: A=10 B=10 → 20
      // feb: A=80 B=70 → 150 (top)
      // mar: A=15 B=15 → 30
      // apr: A=60 B=50 → 110 (top)
      { __period__: 'A', region: 'jan', metric: 10 },
      { __period__: 'B', region: 'jan', metric: 10 },
      { __period__: 'A', region: 'feb', metric: 80 },
      { __period__: 'B', region: 'feb', metric: 70 },
      { __period__: 'A', region: 'mar', metric: 15 },
      { __period__: 'B', region: 'mar', metric: 15 },
      { __period__: 'A', region: 'apr', metric: 60 },
      { __period__: 'B', region: 'apr', metric: 50 },
    ]);
    const t = truncatePivot(p, 2);
    // feb + apr are the top two by sum, but the result keeps the
    // original (chronological-ish) source order: feb before apr.
    expect(t.categories).toEqual(['feb', 'apr']);
    expect(t.seriesA).toEqual([80, 60]);
    expect(t.seriesB).toEqual([70, 50]);
    expect(t.hasA).toBe(true);
    expect(t.hasB).toBe(true);
  });

  it('treats missing-side categories as zero on that side when ranking', () => {
    const p = build([
      // 'only-a': A=100 B=0 → 100
      // 'small-both': A=10 B=10 → 20
      // 'only-b': A=0 B=50 → 50
      { __period__: 'A', region: 'only-a', metric: 100 },
      { __period__: 'A', region: 'small-both', metric: 10 },
      { __period__: 'B', region: 'small-both', metric: 10 },
      { __period__: 'B', region: 'only-b', metric: 50 },
    ]);
    const t = truncatePivot(p, 2);
    // Top two: only-a (100) and only-b (50). Source order: only-a, only-b.
    expect(t.categories).toEqual(['only-a', 'only-b']);
  });
});
