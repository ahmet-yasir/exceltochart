/**
 * SQL builder for the `distinctValues` worker RPC, factored out so the
 * query shape can be unit-tested without booting DuckDB-WASM.
 */
import type { ColumnTransform } from '@/types/query';
import { buildTransformExpr } from '@/engine/value-transforms';

/** Escape a DuckDB identifier (table / column name). */
function escId(name: string): string {
  return '"' + name.replace(/"/g, '""') + '"';
}

/** Escape a SQL string literal. */
function escStr(value: string): string {
  return "'" + value.replace(/'/g, "''") + "'";
}

/**
 * Build the top-N distinct-value query for a column. Cast to VARCHAR so
 * DATE / DOUBLE columns render consistently in the filter popover.
 *
 * When `transform` is supplied, the inner projection uses the transform's
 * CASE expression instead of a plain column reference — so the multi-select
 * filter lists the mapped labels (e.g. `"Istanbul"` instead of `"ist"` /
 * `"istanbul"` / `"İstanbul"`), matching what every chart displays.
 *
 * The query fetches `limit + 1` rows; callers infer `hasMore = rows > limit`
 * and slice the last row off.
 */
export function buildDistinctValuesSql(args: {
  source: string;
  column: string;
  search?: string;
  limit: number;
  transform?: ColumnTransform;
}): string {
  const { source, column, search, transform } = args;
  const limit = Math.max(1, Math.floor(args.limit));
  const tbl = escId(source);
  const inner = transform
    ? buildTransformExpr(transform)
    : `CAST(${escId(column)} AS VARCHAR)`;
  const where = ['v IS NOT NULL'];
  if (search && search.length > 0) {
    where.push(`v ILIKE ${escStr('%' + search + '%')}`);
  }
  return (
    `SELECT v, COUNT(*) AS c FROM (` +
    `SELECT ${inner} AS v FROM ${tbl}` +
    `) WHERE ${where.join(' AND ')} ` +
    `GROUP BY v ORDER BY c DESC, v ASC LIMIT ${limit + 1}`
  );
}
