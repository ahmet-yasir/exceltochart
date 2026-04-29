/**
 * Pivot helpers for compare-mode rows (D-020 step 4).
 *
 * The worker returns rows of the shape:
 *   `{ __period__: 'A' | 'B', <groupBy>: any, <metric_alias>: number }`
 *
 * Widgets need a two-series view:
 *   `categories: ['EU', 'US']`
 *   `seriesA:    [1000, 2000]`
 *   `seriesB:    [800,  1900]`
 *
 * This module is purely functional and independent of ECharts so the
 * tests can lock the contract without spinning up the chart engine.
 */

import type { QueryResultRow } from '@/types/query';

export type PivotedCompare = {
  /** Distinct group-by values in source order. Empty when the spec has no groupBy. */
  categories: string[];
  /** Period-A metric value per category, aligned to `categories`. */
  seriesA: number[];
  /** Period-B metric value per category, aligned to `categories`. */
  seriesB: number[];
  /** True iff at least one row tagged 'A' was found. */
  hasA: boolean;
  /** True iff at least one row tagged 'B' was found. */
  hasB: boolean;
};

/** Period KPI summary — used by the KPI widget's compare layout. */
export type CompareKpi = {
  /** Period-A aggregate value, or `null` when missing. */
  valueA: number | null;
  /** Period-B aggregate value, or `null` when missing. */
  valueB: number | null;
  /** Absolute delta (A - B), or `null` when either side is missing. */
  delta: number | null;
  /** Percent change `(A - B) / B`, `null` when B is zero / missing. */
  percent: number | null;
};

/**
 * Pivot rows tagged with `__period__` into aligned A / B series indexed
 * by the chosen group-by column. Missing cells default to zero so the
 * chart shows a flat baseline rather than a gap; downstream code can
 * treat zero specially if desired.
 */
export function pivotCompareRows(
  rows: readonly QueryResultRow[],
  groupByColumn: string,
  metricAlias: string,
): PivotedCompare {
  const cats: string[] = [];
  const aMap = new Map<string, number>();
  const bMap = new Map<string, number>();
  let hasA = false;
  let hasB = false;

  for (const row of rows) {
    const period = row['__period__'];
    const cat = String(row[groupByColumn] ?? '');
    if (!cats.includes(cat)) cats.push(cat);
    const value = toNumber(row[metricAlias]);
    if (period === 'A') {
      aMap.set(cat, value);
      hasA = true;
    } else if (period === 'B') {
      bMap.set(cat, value);
      hasB = true;
    }
  }

  return {
    categories: cats,
    seriesA: cats.map((c) => aMap.get(c) ?? 0),
    seriesB: cats.map((c) => bMap.get(c) ?? 0),
    hasA,
    hasB,
  };
}

/**
 * Reduce compare rows for a KPI widget (no groupBy). Pulls the
 * single-row aggregate per period and computes delta + percent.
 */
export function summarizeCompareKpi(
  rows: readonly QueryResultRow[],
  metricAlias: string,
): CompareKpi {
  let valueA: number | null = null;
  let valueB: number | null = null;
  for (const row of rows) {
    const v = toNumber(row[metricAlias]);
    if (row['__period__'] === 'A') valueA = v;
    else if (row['__period__'] === 'B') valueB = v;
  }
  const delta =
    valueA != null && valueB != null ? valueA - valueB : null;
  const percent =
    valueA != null && valueB != null && valueB !== 0
      ? (valueA - valueB) / valueB
      : null;
  return { valueA, valueB, delta, percent };
}

function toNumber(v: unknown): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}
