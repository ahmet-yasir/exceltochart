/**
 * Pure helpers for building DuckDB SQL expressions from user-supplied
 * column-type overrides. Kept separate from the worker module so it can
 * be unit-tested without instantiating DuckDB or Comlink.
 */
import type { ColumnDateFormat, ColumnOverride } from '@/types/dataset';

/** Escape a DuckDB identifier. Duplicated from the worker — keep in sync. */
function escId(name: string): string {
  return '"' + name.replace(/"/g, '""') + '"';
}

/** Date format key → parse expression. Mirrors the worker's DATE_FORMATS. */
const DATE_PARSERS: Record<ColumnDateFormat, (canon: string) => string> = {
  iso: (c) => `TRY_CAST(${c} AS DATE)`,
  tr_dot: (c) => `try_strptime(${c}, '%d.%m.%Y')`,
  tr_slash: (c) => `try_strptime(${c}, '%d/%m/%Y')`,
  tr_dash: (c) => `try_strptime(${c}, '%d-%m-%Y')`,
};

/**
 * Build the typed-view SELECT expression for a single override.
 * Values that fail the target cast become NULL (TRY_CAST / try_strptime).
 */
export function buildOverrideExpr(col: string, o: ColumnOverride): string {
  const esc = escId(col);
  const canon = `NULLIF(TRIM(${esc}), '')`;
  if (o.type === 'text') return `${canon} AS ${esc}`;
  if (o.type === 'numeric') {
    if (o.trNumeric) {
      return `TRY_CAST(REPLACE(REPLACE(${canon}, '.', ''), ',', '.') AS DOUBLE) AS ${esc}`;
    }
    return `TRY_CAST(${canon} AS DOUBLE) AS ${esc}`;
  }
  const parse = DATE_PARSERS[o.dateFormat];
  return `CAST(${parse(canon)} AS DATE) AS ${esc}`;
}
