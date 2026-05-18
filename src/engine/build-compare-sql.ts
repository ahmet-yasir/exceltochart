/**
 * SQL builder for compare-mode queries (D-020 step 3).
 *
 * Wraps a normal {@link QuerySpec} in an outer SELECT that:
 *   - filters rows to the union of period A and period B windows,
 *   - tags each row with `period` ∈ `'A' | 'B'`,
 *   - groups by `(period, ...spec.groupBy)` and aggregates metrics
 *     the same way the normal query would.
 *
 * The result is a single rowset where each (groupBy, period) pair
 * has its own aggregate row — the widget renderer pivots this into
 * the two-series shape it draws.
 *
 * Filters from the spec apply to both periods. The date column the
 * comparison is anchored on is *not* exposed as a normal filter —
 * the period windows replace any explicit filter on that column.
 */

import type { QuerySpec, FilterExpression } from '@/types/query';
import type { CompareConfigEntry } from '@/persistence/config-db';
import { escId, buildCondition } from './sql-utils';
import { buildTransformExpr } from './value-transforms';
import { periodBounds } from './compare-bounds';

export type CompareSqlInput = {
  spec: QuerySpec;
  config: CompareConfigEntry;
};

/**
 * Whole-day diff between two ISO `YYYY-MM-DD` strings (UTC midnight).
 * Used to precompute the integer shift for the period-relative date
 * alignment (see `buildCompareSql`'s `datePeriodShift` block).
 */
function daysBetween(isoLater: string, isoEarlier: string): number {
  const later = Date.UTC(
    +isoLater.slice(0, 4),
    +isoLater.slice(5, 7) - 1,
    +isoLater.slice(8, 10),
  );
  const earlier = Date.UTC(
    +isoEarlier.slice(0, 4),
    +isoEarlier.slice(5, 7) - 1,
    +isoEarlier.slice(8, 10),
  );
  return Math.round((later - earlier) / 86_400_000);
}

/**
 * Produce the SQL that returns the two-period rowset. Period column
 * comes back as the literal string `'A'` or `'B'` so the widget layer
 * can map it onto the user's chosen labels (D-020).
 *
 * Two SQL shapes:
 *   - **Preview shape** (no metrics + no groupBy): `SELECT *, ... AS
 *     __period__ FROM ...` — used by the dashboard's data preview
 *     table. Rows aren't aggregated; every row carries its period
 *     tag so the table can split visually by period.
 *   - **Aggregate shape**: `SELECT __period__, groupBy..., metrics
 *     FROM ... GROUP BY __period__, groupBy...` — used by chart and
 *     KPI widgets. Each (period, groupBy) cell collapses to one row.
 */
export function buildCompareSql({ spec, config }: CompareSqlInput): string {
  const transforms = spec.transforms;
  const dateExpr = escId(config.dateColumn);

  const a = periodBounds(config.granularity, config.periodA);
  const b = periodBounds(config.granularity, config.periodB);

  /**
   * Period-relative alignment for the compare date column. When the
   * group-by column equals `config.dateColumn`, period A rows pass
   * their date through unchanged but period B rows get shifted onto
   * period A's calendar by `(A.start - B.start)` days. Same position
   * within the period → same projected date → pivot overlays them on
   * shared x-axis ticks (Phase-10 step 1.3). Skipped when the user has
   * applied a value-transform on the date column (their transform wins).
   *
   * The shift is computed in JS as an integer literal so we emit
   * `<date> + 365` instead of `<date> + (DATE 'A' - DATE 'B')` — DuckDB
   * resolves the latter to `+(DATE, BIGINT)` which has no candidate
   * (only `+(DATE, INTEGER)` exists), so an inline DATE-DATE subtraction
   * fails to bind even though it would have computed the right value.
   */
  const shiftDays = daysBetween(a.start, b.start);
  // The CAST keeps the Arrow encoding pinned to DATE for both branches —
  // without it, mixing `${dateExpr}` (raw column ref) and `${dateExpr} + N`
  // (arithmetic) in a CASE produced a value the JS side received as a
  // numeric epoch (likely microseconds since epoch via bigint→number in
  // `executeQueryInner`), which the pivot's `categoryKey` then stringified
  // into "1656896000…" labels instead of dates.
  const datePeriodShift = `CAST(CASE
    WHEN ${dateExpr} >= DATE '${a.start}' AND ${dateExpr} < DATE '${a.end}' THEN ${dateExpr}
    ELSE ${dateExpr} + ${shiftDays}
  END AS DATE)`;

  const groupExpr = (col: string): string => {
    const t = transforms?.[col];
    if (t) return buildTransformExpr(t);
    const baseExpr = col === config.dateColumn ? datePeriodShift : escId(col);
    const bucket = spec.groupByBuckets?.[col];
    if (!bucket) return baseExpr;
    return `DATE_TRUNC('${bucket}', ${baseExpr})`;
  };
  const filterColExpr = (col: string): string => {
    const t = transforms?.[col];
    return t ? buildTransformExpr(t) : escId(col);
  };

  const periodCase = `CASE
    WHEN ${dateExpr} >= DATE '${a.start}' AND ${dateExpr} < DATE '${a.end}' THEN 'A'
    WHEN ${dateExpr} >= DATE '${b.start}' AND ${dateExpr} < DATE '${b.end}' THEN 'B'
  END`;

  const periodPredicate = `((${dateExpr} >= DATE '${a.start}' AND ${dateExpr} < DATE '${a.end}') OR (${dateExpr} >= DATE '${b.start}' AND ${dateExpr} < DATE '${b.end}'))`;
  const userFilters = spec.filters.filter(
    (f: FilterExpression) => f.column !== config.dateColumn,
  );
  const whereParts: string[] = [periodPredicate];
  for (const f of userFilters) whereParts.push(buildCondition(f, filterColExpr));
  const whereClause = `WHERE ${whereParts.join(' AND ')}`;

  // Preview shape — no metrics + no groupBy means the caller wants
  // raw rows (e.g. the dashboard's data preview table). Skip the
  // aggregate path entirely; emit `SELECT *` plus the period tag.
  const isPreview = spec.metrics.length === 0 && spec.groupBy.length === 0;
  if (isPreview) {
    const previewParts: string[] = [
      `SELECT *, ${periodCase} AS __period__`,
      `FROM ${escId(spec.source)}`,
      whereClause,
      `ORDER BY __period__, ${dateExpr}`,
    ];
    if (spec.limit && spec.limit > 0) {
      previewParts.push(`LIMIT ${Math.floor(spec.limit)}`);
    }
    return previewParts.join(' ');
  }

  // SELECT projections: __period__, group-by columns, then metrics.
  const selectCols: string[] = [`${periodCase} AS __period__`];
  for (const col of spec.groupBy) {
    const expr = groupExpr(col);
    selectCols.push(expr === escId(col) ? expr : `${expr} AS ${escId(col)}`);
  }
  for (const m of spec.metrics) {
    const agg = m.aggregation.toUpperCase();
    if (agg === 'COUNT_DISTINCT') {
      selectCols.push(`COUNT(DISTINCT ${escId(m.column)}) AS ${escId(m.alias)}`);
    } else if (agg === 'MEDIAN') {
      selectCols.push(`MEDIAN(${escId(m.column)}) AS ${escId(m.alias)}`);
    } else {
      selectCols.push(`${agg}(${escId(m.column)}) AS ${escId(m.alias)}`);
    }
  }

  const parts: string[] = [
    `SELECT ${selectCols.join(', ')}`,
    `FROM ${escId(spec.source)}`,
    // WHERE — period membership is mandatory; filters from the spec ANDed
    // in. Filters that target the comparison's date column are dropped
    // (the period windows replace them) to avoid contradictory predicates.
    whereClause,
  ];

  // GROUP BY — period plus spec's groupBy.
  const groupByCols: string[] = ['__period__'];
  for (const col of spec.groupBy) groupByCols.push(groupExpr(col));
  parts.push(`GROUP BY ${groupByCols.join(', ')}`);

  // ORDER BY — keep spec's sort if any; else sort by groupBy then period
  // so widgets can pivot rows in a predictable order.
  if (spec.sort && spec.sort.length > 0) {
    const sortCols = spec.sort.map(
      (s) => `${escId(s.column)} ${s.direction.toUpperCase()}`,
    );
    parts.push(`ORDER BY ${sortCols.join(', ')}, __period__`);
  } else if (spec.groupBy.length > 0) {
    parts.push(
      `ORDER BY ${spec.groupBy.map((c) => escId(c)).join(', ')}, __period__`,
    );
  } else {
    parts.push('ORDER BY __period__');
  }

  // No LIMIT here: a top-N filter inside compare mode would be confusing
  // because it could chop off period B for a category that's small in
  // period A. The widget layer can apply its own client-side ranking.

  return parts.join(' ');
}
