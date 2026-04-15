/**
 * SQL builder for the `distinctValues` worker RPC, factored out so the
 * query shape can be unit-tested without booting DuckDB-WASM.
 */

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
 * The query fetches `limit + 1` rows; callers infer `hasMore = rows > limit`
 * and slice the last row off.
 */
export function buildDistinctValuesSql(args: {
  source: string;
  column: string;
  search?: string;
  limit: number;
}): string {
  const { source, column, search } = args;
  const limit = Math.max(1, Math.floor(args.limit));
  const tbl = escId(source);
  const id = escId(column);
  const where = ['v IS NOT NULL'];
  if (search && search.length > 0) {
    where.push(`v ILIKE ${escStr('%' + search + '%')}`);
  }
  return (
    `SELECT v, COUNT(*) AS c FROM (` +
    `SELECT CAST(${id} AS VARCHAR) AS v FROM ${tbl}` +
    `) WHERE ${where.join(' AND ')} ` +
    `GROUP BY v ORDER BY c DESC, v ASC LIMIT ${limit + 1}`
  );
}
