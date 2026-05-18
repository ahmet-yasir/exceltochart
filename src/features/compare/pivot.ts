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

/** Per-category delta — used by the comparison-table widget. */
export type CompareDeltaRow = {
  category: string;
  /** Period A value (defaults to 0 when missing). */
  valueA: number;
  /** Period B value (defaults to 0 when missing). */
  valueB: number;
  /** Absolute delta (A - B). */
  delta: number;
  /** Percent change `(A - B) / B`, `null` when B is zero. */
  percent: number | null;
};

/**
 * Build per-category delta rows from a {@link PivotedCompare} result.
 * Sorted by signed delta descending so positive movers come first
 * and negative movers last; callers slice from each end for the
 * winners + losers tables.
 */
export function buildCompareDeltas(
  pivot: PivotedCompare,
): CompareDeltaRow[] {
  const rows: CompareDeltaRow[] = pivot.categories.map((category, i) => {
    const valueA = pivot.seriesA[i] ?? 0;
    const valueB = pivot.seriesB[i] ?? 0;
    const delta = valueA - valueB;
    const percent = valueB !== 0 ? delta / valueB : null;
    return { category, valueA, valueB, delta, percent };
  });
  rows.sort((a, b) => b.delta - a.delta);
  return rows;
}

/**
 * Truncate a pivoted compare result to the top-N categories by
 * `seriesA + seriesB` descending. Selected categories are then
 * re-sorted into their original source order so a chronological X
 * axis stays chronological after truncation. No-op when `limit` is
 * `<= 0` or the pivot already has fewer categories.
 *
 * Compare-mode SQL deliberately skips LIMIT (chopping period B for a
 * low-period-A category would distort the comparison — see
 * `build-compare-sql.ts`), so widgets apply the user-chosen row cap
 * here instead, after pivoting onto aligned A/B arrays.
 */
export function truncatePivot(
  pivot: PivotedCompare,
  limit: number,
): PivotedCompare {
  if (limit <= 0 || pivot.categories.length <= limit) return pivot;
  type Ranked = { cat: string; i: number; sum: number };
  const ranked: Ranked[] = pivot.categories.map((cat, i) => ({
    cat,
    i,
    sum: (pivot.seriesA[i] ?? 0) + (pivot.seriesB[i] ?? 0),
  }));
  ranked.sort((a, b) => b.sum - a.sum);
  const top = ranked.slice(0, limit);
  // Re-sort selected by original index so the truncated axis still
  // reads in the same order the upstream SQL produced (chronological
  // for time axes, the SQL's deterministic order for the rest).
  top.sort((a, b) => a.i - b.i);
  return {
    categories: top.map((r) => r.cat),
    seriesA: top.map((r) => pivot.seriesA[r.i] ?? 0),
    seriesB: top.map((r) => pivot.seriesB[r.i] ?? 0),
    hasA: pivot.hasA,
    hasB: pivot.hasB,
  };
}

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
 * Stringify a category value for keying / display. Date instances and
 * epoch numbers are normalised to `YYYY-MM-DD` so downstream axis
 * formatters (chart-axis-config.formatAxisLabel /
 * formatBucketedDate) can re-format them as DD.MM.YYYY. Without this
 * normalisation, `String(date)` would emit
 * `"Tue Jul 02 2024 00:00:00 GMT+0300"` which the formatters can't
 * parse and would render verbatim on the X axis.
 *
 * Epoch numbers slip in when DuckDB's CASE-on-DATE result lands on the
 * JS side as a bigint→number through `executeQueryInner` (observed on
 * the compare-mode period-shift expression, Phase-10 step 1.3). The
 * 1e11 threshold is roughly 1973 in ms-since-epoch — small enough to
 * cover any real dataset, big enough to leave plain numeric categories
 * (sale amounts, counts, tier ids) untouched.
 */
const MIN_EPOCH_MS = 1e11;

function isoFromEpoch(ms: number): string | null {
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return null;
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return `${y}-${m < 10 ? '0' + m : m}-${day < 10 ? '0' + day : day}`;
}

function categoryKey(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const iso = isoFromEpoch(value.getTime());
    if (iso) return iso;
  }
  if (typeof value === 'number' && Number.isFinite(value) && value >= MIN_EPOCH_MS) {
    const iso = isoFromEpoch(value);
    if (iso) return iso;
  }
  if (typeof value === 'bigint') {
    const n = Number(value);
    if (Number.isFinite(n) && n >= MIN_EPOCH_MS) {
      const iso = isoFromEpoch(n);
      if (iso) return iso;
    }
  }
  return String(value ?? '');
}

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
    const cat = categoryKey(row[groupByColumn]);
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
