/**
 * Stringify a category value for keying. Mirrors the compare-mode
 * `categoryKey` helper (`@/features/compare/pivot.ts`) so date columns
 * normalise to `YYYY-MM-DD` regardless of whether the value arrives
 * from DuckDB as a Date instance, a ms-epoch number, or a bigint epoch.
 * Without normalisation, two rows for the same day would be hashed by
 * their distinct `String(...)` forms ("2024-07-02" vs "Tue Jul 02 …")
 * and end up on different categories.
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

export function categoryKey(value: unknown): string {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const iso = isoFromEpoch(value.getTime());
    if (iso) return iso;
  }
  if (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= MIN_EPOCH_MS
  ) {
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
