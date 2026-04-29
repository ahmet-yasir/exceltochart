/**
 * Compute the [start, end) date bounds for a {@link ComparePeriod}.
 * `start` is inclusive, `end` is exclusive — callers stitch them into
 * `date >= start AND date < end` predicates.
 *
 * Returns ISO `YYYY-MM-DD` strings, which DuckDB happily implicitly
 * casts to DATE / TIMESTAMP for both date-typed and timestamp-typed
 * columns. Pulled into its own module so the SQL builder and the unit
 * tests can share it without touching the rest of the compare layer.
 */

import type {
  CompareGranularity,
  ComparePeriod,
} from '@/persistence/config-db';

/** Pad a number to two digits, e.g. `3` → `'03'`. */
function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** ISO `YYYY-MM-DD` for the first day of `(year, month)`. */
function isoFirst(year: number, month: number): string {
  return `${year}-${pad2(month)}-01`;
}

export type DateBounds = {
  /** Inclusive lower bound, ISO `YYYY-MM-DD`. */
  start: string;
  /** Exclusive upper bound, ISO `YYYY-MM-DD`. */
  end: string;
};

/**
 * Resolve the [start, end) date window for a granularity + period pair.
 *
 *   monthly    → one calendar month
 *   quarterly  → three months starting at the quarter's first month
 *   semiannual → six months (Jan-Jun or Jul-Dec)
 *   yearly     → the full calendar year
 */
export function periodBounds(
  granularity: CompareGranularity,
  period: ComparePeriod,
): DateBounds {
  const { year } = period;
  if (granularity === 'yearly') {
    return {
      start: `${year}-01-01`,
      end: `${year + 1}-01-01`,
    };
  }
  if (granularity === 'monthly') {
    const m = period.sub ?? 1;
    const startMonth = m;
    const endYear = m === 12 ? year + 1 : year;
    const endMonth = m === 12 ? 1 : m + 1;
    return {
      start: isoFirst(year, startMonth),
      end: isoFirst(endYear, endMonth),
    };
  }
  if (granularity === 'quarterly') {
    const q = period.sub ?? 1;
    const startMonth = (q - 1) * 3 + 1;
    const endMonth = startMonth + 3;
    return {
      start: isoFirst(year, startMonth),
      end:
        endMonth > 12
          ? isoFirst(year + 1, endMonth - 12)
          : isoFirst(year, endMonth),
    };
  }
  // semiannual
  const h = period.sub ?? 1;
  const startMonth = h === 1 ? 1 : 7;
  const endYear = h === 1 ? year : year + 1;
  const endMonth = h === 1 ? 7 : 1;
  return {
    start: isoFirst(year, startMonth),
    end: isoFirst(endYear, endMonth),
  };
}
