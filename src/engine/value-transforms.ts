/**
 * Pure helpers for building DuckDB SQL expressions from user-supplied
 * value transforms (categorical mapping + numeric bucketing).
 *
 * Kept separate from the worker so it can be unit-tested without
 * instantiating DuckDB. Mirrors the pattern used by `column-overrides`.
 */
import type { ColumnTransform } from '@/types/query';

/** Escape a DuckDB identifier. Duplicated from the worker — keep in sync. */
function escId(name: string): string {
  return '"' + name.replace(/"/g, '""') + '"';
}

/** Escape a SQL string literal (single-quote doubling). */
function escStr(v: string): string {
  return "'" + v.replace(/'/g, "''") + "'";
}

const DEFAULT_OTHER = 'Diğer';

/**
 * Build a CASE expression that rewrites the column value according to
 * the transform. The expression evaluates to a VARCHAR; keep that in
 * mind when chaining with numeric operators (buckets are labeled, not
 * numeric ranges — compare the labels as strings).
 *
 * The expression does NOT include the `AS alias` suffix — callers
 * decide whether to use it in SELECT (with alias) or WHERE (bare).
 */
export function buildTransformExpr(t: ColumnTransform): string {
  const esc = escId(t.column);
  if (t.kind === 'map') {
    const entries = Object.entries(t.mapping);
    if (entries.length === 0) {
      // No mapping rules — collapse to ELSE only.
      return t.fallback === 'other'
        ? `${escStr(t.otherLabel ?? DEFAULT_OTHER)}`
        : `CAST(${esc} AS VARCHAR)`;
    }
    const whens = entries
      .map(
        ([src, dst]) => `WHEN ${esc} = ${escStr(src)} THEN ${escStr(dst)}`,
      )
      .join(' ');
    const elseExpr =
      t.fallback === 'other'
        ? escStr(t.otherLabel ?? DEFAULT_OTHER)
        : `CAST(${esc} AS VARCHAR)`;
    return `CASE ${whens} ELSE ${elseExpr} END`;
  }

  // bin
  if (t.bins.length === 0) {
    return `CAST(${esc} AS VARCHAR)`;
  }
  const whens = t.bins
    .map((b) => {
      const conds: string[] = [];
      if (b.min !== undefined) conds.push(`${esc} >= ${b.min}`);
      if (b.max !== undefined) conds.push(`${esc} < ${b.max}`);
      const cond = conds.length > 0 ? conds.join(' AND ') : 'TRUE';
      return `WHEN ${cond} THEN ${escStr(b.label)}`;
    })
    .join(' ');
  const elseExpr = escStr(t.otherLabel ?? DEFAULT_OTHER);
  return `CASE ${whens} ELSE ${elseExpr} END`;
}
