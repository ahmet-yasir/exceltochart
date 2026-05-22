/**
 * Arrow-row helpers shared between the worker's query path and the
 * file-ingest path. Pulled out of `query.worker.ts` during R-2 because
 * the bigint coercion pattern was duplicated five times — every
 * `result.toArray().map(...)` call inlined the same loop.
 */

/**
 * Convert an Arrow row to a plain JS object, coercing bigints to
 * `Number` so the result survives Comlink's structured-clone boundary.
 *
 * Use this for query results that flow back to React (executeQuery,
 * executeCompareQuery, export). Numeric precision past 2^53 is not a
 * concern for any column we surface to widgets — counts, sums, and
 * pivoted metrics all live well inside safe-integer range.
 */
export function toJsRow(row: { toJSON(): unknown }): Record<string, unknown> {
  const json = row.toJSON() as Record<string, unknown>;
  for (const k of Object.keys(json)) {
    if (typeof json[k] === 'bigint') json[k] = Number(json[k]);
  }
  return json;
}

/**
 * Same as {@link toJsRow} but coerces bigints to strings. Used by
 * `buildPreview` because Comlink's structured-clone path through
 * Workers historically choked on bigint cells in DESCRIBE results on
 * some Chromium builds; stringifying at the boundary sidesteps that
 * while keeping the value lossless for display.
 */
export function toJsRowSafe(
  row: { toJSON(): unknown },
): Record<string, unknown> {
  const json = row.toJSON() as Record<string, unknown>;
  for (const k of Object.keys(json)) {
    if (typeof json[k] === 'bigint') json[k] = (json[k] as bigint).toString();
  }
  return json;
}
