/**
 * Dataset profiling — type hints, null ratio, cardinality, and
 * semantic-type detection. **Sampling-based** (10 000 rows by default);
 * never performs a full-scan so it stays well under the 1 s target
 * on 100 k row datasets (brief §5, Phase 6).
 *
 * Layered intentionally:
 *  - Pure helpers (`inferSemanticHint`, SQL builders) — unit-testable
 *  - `runProfileWithConnection` — DuckDB-bound, called from the worker
 */
import type { AsyncDuckDBConnection } from '@duckdb/duckdb-wasm';
import type { ColumnMeta } from '@/types/dataset';

export type SemanticHint = 'country' | 'currency' | 'email' | 'date' | 'id';

export type ColumnProfile = {
  name: string;
  sqlType: string;
  nullRatio: number;
  distinctCount: number;
  sampleCount: number;
  semanticHint?: SemanticHint;
  sampleValues: string[];
};

/** Ratio threshold for classifying a column by value-pattern heuristics. */
const SEMANTIC_MIN_RATIO = 0.9;
/** Top-N distinct values returned for UI previews / filter popovers. */
export const PROFILE_SAMPLE_VALUES_N = 20;
/** Default sample size. DuckDB returns the full table when it is smaller. */
export const PROFILE_SAMPLE_ROWS = 10_000;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CURRENCY_RE =
  /^\s*[$€£₺¥]\s*-?\d|-?\d[\d.,]*\s*(?:USD|EUR|GBP|TRY|TL|JPY|₺|\$|€|£|¥)\s*$/i;
const ISO_COUNTRY_RE = /^[A-Z]{2,3}$/;

/** Small, conservative list — avoids false positives on random 2-letter codes. */
const ISO_COUNTRIES = new Set([
  'TR', 'US', 'GB', 'DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'CH',
  'AT', 'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'GR', 'PT', 'IE',
  'CA', 'MX', 'BR', 'AR', 'CL', 'CO', 'PE',
  'JP', 'CN', 'KR', 'IN', 'RU', 'UA', 'AU', 'NZ',
  'SA', 'AE', 'EG', 'ZA', 'IL',
  'TUR', 'USA', 'GBR', 'DEU', 'FRA', 'ITA', 'ESP', 'NLD', 'RUS', 'CHN',
  'JPN', 'IND', 'BRA', 'CAN', 'AUS',
]);

/**
 * Detect a semantic type from the SQL type, column name, and a sample
 * of distinct values. Returns `undefined` when no hint matches.
 *
 * Order matters: SQL-type evidence > name evidence > value patterns.
 */
export function inferSemanticHint(
  sqlType: string,
  columnName: string,
  sampleValues: readonly string[],
): SemanticHint | undefined {
  const upper = sqlType.toUpperCase();
  if (upper.includes('DATE') || upper.includes('TIMESTAMP')) return 'date';

  const nameLower = columnName.toLowerCase();
  if (/(?:^|[_\s-])id$|^id$|_uuid$/.test(nameLower)) return 'id';

  const clean = sampleValues.filter((v) => v != null && v.length > 0);
  if (clean.length === 0) return undefined;

  const ratio = (pred: (v: string) => boolean): number =>
    clean.filter(pred).length / clean.length;

  if (ratio((v) => EMAIL_RE.test(v)) >= SEMANTIC_MIN_RATIO) return 'email';
  if (ratio((v) => CURRENCY_RE.test(v)) >= SEMANTIC_MIN_RATIO) return 'currency';
  if (
    ratio(
      (v) => ISO_COUNTRY_RE.test(v) && ISO_COUNTRIES.has(v.toUpperCase()),
    ) >= SEMANTIC_MIN_RATIO
  ) {
    return 'country';
  }

  return undefined;
}

/** Escape a DuckDB identifier (table / column name). */
function escId(name: string): string {
  return '"' + name.replace(/"/g, '""') + '"';
}

/** Compact bookkeeping: per-column alias keys used in the aggregate row. */
type ProfileKeys = { nulls: string; distinct: string };

/**
 * Build the single-scan aggregate SQL that returns the sample size plus
 * null counts and distinct counts for every column.
 *
 * Returns the SQL and a parallel array of result-column keys so callers
 * do not have to reconstruct them from user-provided column names.
 */
export function buildProfileAggregateSql(
  viewName: string,
  columns: readonly ColumnMeta[],
  sampleSize: number,
): { sql: string; keys: ProfileKeys[] } {
  const keys: ProfileKeys[] = [];
  const parts: string[] = [];

  columns.forEach((col, i) => {
    const id = escId(col.name);
    const nulls = `__n_${i}`;
    const distinct = `__d_${i}`;
    keys.push({ nulls, distinct });
    parts.push(`COUNT(*) FILTER (WHERE ${id} IS NULL) AS "${nulls}"`);
    parts.push(`COUNT(DISTINCT ${id}) AS "${distinct}"`);
  });

  const select = ['COUNT(*) AS __n', ...parts].join(', ');
  const sql =
    `WITH s AS (SELECT * FROM ${escId(viewName)} USING SAMPLE ${Math.floor(sampleSize)} ROWS) ` +
    `SELECT ${select} FROM s`;
  return { sql, keys };
}

/**
 * Build the top-N distinct-value SQL for a single column, cast to VARCHAR
 * so the UI does not have to worry about DATE / DOUBLE rendering.
 */
export function buildSampleValuesSql(
  viewName: string,
  column: string,
  sampleSize: number,
  topN: number,
): string {
  const id = escId(column);
  return (
    `SELECT v, COUNT(*) AS c FROM (` +
    `SELECT CAST(${id} AS VARCHAR) AS v FROM ${escId(viewName)} ` +
    `USING SAMPLE ${Math.floor(sampleSize)} ROWS` +
    `) WHERE v IS NOT NULL GROUP BY v ORDER BY c DESC LIMIT ${Math.floor(topN)}`
  );
}

/** Coerce a possibly-BigInt DuckDB cell into a plain number. */
function toNumber(v: unknown): number {
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'number') return v;
  if (v == null) return 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Run profiling against an existing DuckDB connection. The caller is the
 * worker; this function does not know or care about Comlink plumbing.
 */
export async function runProfileWithConnection(
  conn: AsyncDuckDBConnection,
  viewName: string,
  columns: readonly ColumnMeta[],
  sampleSize: number = PROFILE_SAMPLE_ROWS,
  topN: number = PROFILE_SAMPLE_VALUES_N,
): Promise<ColumnProfile[]> {
  if (columns.length === 0) return [];

  const { sql: aggSql, keys } = buildProfileAggregateSql(
    viewName,
    columns,
    sampleSize,
  );
  const aggResult = await conn.query(aggSql);
  const aggRow = aggResult.toArray()[0]?.toJSON() as
    | Record<string, unknown>
    | undefined;
  const sampleCount = toNumber(aggRow?.__n);

  const sampleValuesPerCol = await Promise.all(
    columns.map(async (col) => {
      const sql = buildSampleValuesSql(viewName, col.name, sampleSize, topN);
      const r = await conn.query(sql);
      return r.toArray().map((row) => {
        const j = row.toJSON() as Record<string, unknown>;
        return String(j.v ?? '');
      });
    }),
  );

  return columns.map((col, i) => {
    const k = keys[i]!;
    const nulls = toNumber(aggRow?.[k.nulls]);
    const distinctCount = toNumber(aggRow?.[k.distinct]);
    const sampleValues = sampleValuesPerCol[i] ?? [];
    const profile: ColumnProfile = {
      name: col.name,
      sqlType: col.sqlType,
      nullRatio: sampleCount > 0 ? nulls / sampleCount : 0,
      distinctCount,
      sampleCount,
      sampleValues,
    };
    const hint = inferSemanticHint(col.sqlType, col.name, sampleValues);
    if (hint) profile.semanticHint = hint;
    return profile;
  });
}
