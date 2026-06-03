/**
 * File ingestion path for the query worker (R-2): CSV/XLSX upload,
 * typed-view construction, and bounded preview generation.
 *
 * All public functions take an explicit {@link DuckDbHandles} rather
 * than reaching for a module-level singleton, so the file-ingest
 * module stays test-friendly even though no tests target it yet.
 */
import * as XLSX from 'xlsx';
import type { ColumnMeta, ColumnOverrides, DatasetPreview } from '@/types/dataset';
import { buildOverrideExpr } from '@/engine/column-overrides';
import { escId } from '@/engine/sql-utils';
import type { DuckDbHandles } from './duckdb-handles';
import { toJsRowSafe } from './arrow-utils';

// ---------------------------------------------------------------------------
// Module-level dataset bookkeeping
// ---------------------------------------------------------------------------

/** Per-table metadata: which columns (by name) are percentage-formatted. */
const percentColumnsMap = new Map<string, Set<string>>();
/** Per-view raw table name (datasetId == view name → raw all_varchar table). */
const rawTableMap = new Map<string, string>();

/** Look up the raw table that backs a dataset view (used by override apply). */
export function getRawTable(datasetId: string): string | undefined {
  return rawTableMap.get(datasetId);
}

/**
 * Turn a file name into a stable DuckDB table identifier. The id is a
 * pure function of the file name: re-uploading the same file yields the
 * same id, so the user's previously persisted dashboard configs (widgets,
 * layouts, pinned filters in Dexie) reattach automatically instead of
 * orphaning. Re-upload also re-creates the underlying DuckDB table from
 * scratch — see `insertCsvAsTable` / `insertXlsxChunked` which drop the
 * existing table before re-inserting.
 */
export function makeTableName(fileName: string): string {
  const base = fileName
    .replace(/\.[^.]+$/, '')
    .replace(/[^\p{L}\p{N}_]/gu, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return base.length > 0 ? base : 'dataset';
}

// ---------------------------------------------------------------------------
// CSV ingest
// ---------------------------------------------------------------------------

/**
 * Check whether raw bytes are valid UTF-8. If not, transcode from
 * latin1 (single-byte superset that covers Windows-1254 Turkish
 * exports) to UTF-8 so DuckDB can parse without unicode errors.
 */
function ensureUtf8(buffer: ArrayBuffer): Uint8Array {
  const bytes = new Uint8Array(buffer);
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return bytes;
  } catch {
    const latin1 = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    return new TextEncoder().encode(latin1);
  }
}

export async function insertCsvAsTable(
  h: DuckDbHandles,
  csvBuffer: ArrayBuffer,
  tableName: string,
): Promise<void> {
  const virtualPath = `${tableName}.csv`;
  const safeBytes = ensureUtf8(csvBuffer);
  await h.db.registerFileBuffer(virtualPath, safeBytes);

  // Drop the typed view + raw table from any prior upload of the same
  // file so the re-ingest starts from a clean slate. Table names are now
  // deterministic (see `makeTableName`), so this is the path that
  // overwrites the previous version of the dataset.
  await h.conn.query(`DROP VIEW IF EXISTS ${escId(`${tableName}_v`)}`);
  await h.conn.query(`DROP TABLE IF EXISTS ${escId(tableName)}`);

  await h.conn.query(`
    CREATE TABLE ${escId(tableName)} AS
    SELECT * FROM read_csv_auto('${virtualPath}',
      header = true,
      ignore_errors = true,
      all_varchar = true
    )
  `);
}

// ---------------------------------------------------------------------------
// XLSX ingest (chunked CSV roundtrip)
// ---------------------------------------------------------------------------

const CHUNK_SIZE = 10_000;

export type XlsxParseContext = {
  sheet: XLSX.WorkSheet;
  range: XLSX.Range;
  percentColumns: Set<number>;
};

/**
 * Parse an XLSX workbook and return sheet context for chunked reading.
 * Does NOT build a giant string — callers iterate chunks.
 */
export function prepareXlsx(buffer: ArrayBuffer): XlsxParseContext {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error('XLSX file contains no sheets');
  const sheet = wb.Sheets[sheetName];
  if (!sheet) throw new Error(`XLSX sheet "${sheetName}" is empty`);

  const range = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1');
  const percentColumns = new Set<number>();

  if (range.e.r >= 1) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r: 1, c });
      const cell = sheet[addr] as XLSX.CellObject | undefined;
      if (cell?.t === 'n' && (cell.w ?? '').includes('%')) {
        percentColumns.add(c);
      }
    }
  }

  return { sheet, range, percentColumns };
}

function buildCsvRow(ctx: XlsxParseContext, r: number): string {
  const cells: string[] = [];
  for (let c = ctx.range.s.c; c <= ctx.range.e.c; c++) {
    const addr = XLSX.utils.encode_cell({ r, c });
    const cell = ctx.sheet[addr] as XLSX.CellObject | undefined;
    if (!cell) {
      cells.push('');
      continue;
    }

    let text: string;
    if (cell.t === 'd') {
      const d = cell.v as Date;
      const yyyy = d.getFullYear();
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      text = `${yyyy}-${mm}-${dd}`;
    } else if (cell.t === 'n') {
      const n = cell.v as number;
      text = ctx.percentColumns.has(c) ? String(n * 100) : String(n);
    } else {
      text = cell.v != null ? String(cell.v) : '';
    }

    if (text.includes(',') || text.includes('"') || text.includes('\n')) {
      text = '"' + text.replace(/"/g, '""') + '"';
    }
    cells.push(text);
  }
  return cells.join(',');
}

/**
 * Convert a range of sheet rows [startRow, endRow) into a CSV string.
 * Always prepends the header row so DuckDB can use `read_csv_auto`
 * with `header = true` on every chunk.
 */
function sheetRowsToCsv(
  ctx: XlsxParseContext,
  startRow: number,
  endRow: number,
): string {
  const lines: string[] = [buildCsvRow(ctx, ctx.range.s.r)];
  for (let r = startRow; r < endRow && r <= ctx.range.e.r; r++) {
    lines.push(buildCsvRow(ctx, r));
  }
  return lines.join('\n');
}

/**
 * Insert XLSX data into DuckDB in chunks of CHUNK_SIZE rows. Each
 * chunk is encoded to CSV, registered as a virtual file, inserted,
 * then discarded — keeps memory flat.
 */
export async function insertXlsxChunked(
  h: DuckDbHandles,
  ctx: XlsxParseContext,
  tableName: string,
): Promise<void> {
  // Same rationale as `insertCsvAsTable`: deterministic table names
  // mean a re-upload must replace any previous version explicitly.
  await h.conn.query(`DROP VIEW IF EXISTS ${escId(`${tableName}_v`)}`);
  await h.conn.query(`DROP TABLE IF EXISTS ${escId(tableName)}`);

  const firstDataRow = ctx.range.s.r + 1;
  const totalDataRows = ctx.range.e.r - ctx.range.s.r;
  const encoder = new TextEncoder();
  let chunkIdx = 0;

  for (let offset = 0; offset < totalDataRows; offset += CHUNK_SIZE) {
    const startRow = firstDataRow + offset;
    const endRow = Math.min(startRow + CHUNK_SIZE, ctx.range.e.r + 1);
    const csvChunk = sheetRowsToCsv(ctx, startRow, endRow);
    const csvBytes = encoder.encode(csvChunk);

    const virtualPath = `${tableName}_chunk${chunkIdx}.csv`;
    await h.db.registerFileBuffer(virtualPath, csvBytes);

    if (chunkIdx === 0) {
      await h.conn.query(`
        CREATE TABLE ${escId(tableName)} AS
        SELECT * FROM read_csv_auto('${virtualPath}',
          header = true, ignore_errors = true, all_varchar = true
        )
      `);
    } else {
      await h.conn.query(`
        INSERT INTO ${escId(tableName)}
        SELECT * FROM read_csv_auto('${virtualPath}',
          header = true, ignore_errors = true, all_varchar = true
        )
      `);
    }

    await h.db.dropFile(virtualPath);
    chunkIdx++;
  }
}

/**
 * After ingest, capture which column names should be displayed as
 * percentages based on the XLSX header row + the percentColumns mask
 * we collected during preparation.
 */
export function recordPercentColumns(
  tableName: string,
  ctx: XlsxParseContext,
): void {
  if (ctx.percentColumns.size === 0) return;
  const headerCsv = buildCsvRow(ctx, ctx.range.s.r);
  const headers = headerCsv.split(',');
  const names = new Set<string>();
  for (const idx of ctx.percentColumns) {
    const name = headers[idx]?.replace(/^"|"$/g, '');
    if (name) names.add(name);
  }
  if (names.size > 0) percentColumnsMap.set(tableName, names);
}

/** Propagate percent column metadata from the raw table onto its view. */
export function carryPercentMetadata(rawTable: string, viewName: string): void {
  const pctNames = percentColumnsMap.get(rawTable);
  if (pctNames) percentColumnsMap.set(viewName, pctNames);
}

// ---------------------------------------------------------------------------
// Typed view (column-type detection + manual overrides)
// ---------------------------------------------------------------------------

/**
 * Supported date formats, probed in priority order. Each entry knows
 * how to produce a castable expression from a canonical (trimmed,
 * empty→NULL) input; the first format with no parse failures wins for
 * that column.
 */
const DATE_FORMATS: { key: string; expr: (canon: string) => string }[] = [
  { key: 'date_iso',      expr: (c) => `TRY_CAST(${c} AS DATE)` },
  { key: 'date_tr_dot',   expr: (c) => `try_strptime(${c}, '%d.%m.%Y')` },
  { key: 'date_tr_slash', expr: (c) => `try_strptime(${c}, '%d/%m/%Y')` },
  { key: 'date_tr_dash',  expr: (c) => `try_strptime(${c}, '%d-%m-%Y')` },
];

/**
 * Minimum share of non-empty rows that must successfully cast for a
 * column to be classified as that type. Stray pivot artefacts like
 * "Genel Toplam" or "(boş)" fall through this threshold and become
 * NULL in the typed view — correct behaviour for BI aggregation.
 */
const PROBE_MIN_RATIO = 0.9;

/**
 * Build probe expressions for a single column to detect its actual type.
 * A type wins if ≥PROBE_MIN_RATIO of non-empty rows cast successfully.
 * Empty/whitespace-only strings are treated as null-equivalent.
 */
function buildTypeProbes(col: string): string {
  const esc = escId(col);
  const canon = `NULLIF(TRIM(${esc}), '')`;
  const nonEmpty = `COUNT(${canon})`;

  const probe = (key: string, castExpr: string, extraHit?: string): string => {
    const hits = `COUNT(CASE WHEN ${castExpr} IS NOT NULL THEN 1 END)`;
    const ratioOk = `${hits} * 1.0 >= ${nonEmpty} * ${PROBE_MIN_RATIO}`;
    const extraCond = extraHit
      ? ` AND COUNT(CASE WHEN ${extraHit} THEN 1 END) > 0`
      : '';
    return `(${hits} > 0 AND ${ratioOk}${extraCond}) AS ${escId(col + '__' + key)}`;
  };

  const parts: string[] = [];
  parts.push(probe('std_num', `TRY_CAST(${canon} AS DOUBLE)`));
  const trNorm = `REPLACE(REPLACE(${canon}, '.', ''), ',', '.')`;
  parts.push(probe('tr_num', `TRY_CAST(${trNorm} AS DOUBLE)`, `${esc} LIKE '%,%'`));
  for (const { key, expr } of DATE_FORMATS) {
    parts.push(probe(key, expr(canon)));
  }
  return parts.join(', ');
}

/**
 * After creating an all_varchar table, build a typed VIEW on top.
 * Detects standard numeric, Turkish-formatted numeric, and date
 * columns. When `overrides` contains an entry for a column, the
 * override wins over auto-detection. The raw table is kept intact;
 * the view is zero-copy.
 *
 * Returns the view name (used as the dataset id going forward).
 */
export async function createTypedView(
  h: DuckDbHandles,
  rawTable: string,
  overrides?: ColumnOverrides,
): Promise<string> {
  const viewName = `${rawTable}_v`;
  const schema = await h.conn.query(`DESCRIBE ${escId(rawTable)}`);
  const cols = schema.toArray().map((r) => {
    const json = r.toJSON() as Record<string, unknown>;
    return String(json.column_name ?? '');
  });

  await h.conn.query(`DROP VIEW IF EXISTS ${escId(viewName)}`);

  const probeCols = cols.filter((c) => !overrides?.[c]);
  const probeRow = probeCols.length === 0
    ? undefined
    : (await (async () => {
        const probeResults = await h.conn.query(
          `SELECT ${probeCols.map(buildTypeProbes).join(', ')} FROM ${escId(rawTable)}`,
        );
        return probeResults.toArray()[0]?.toJSON() as
          | Record<string, unknown>
          | undefined;
      })());

  const toBool = (v: unknown): boolean => v === true || v === 'true';

  const finalCols = cols.map((col) => {
    const override = overrides?.[col];
    if (override) return buildOverrideExpr(col, override);

    const esc = escId(col);
    const canon = `NULLIF(TRIM(${esc}), '')`;
    if (toBool(probeRow?.[`${col}__std_num`])) {
      return `TRY_CAST(${canon} AS DOUBLE) AS ${esc}`;
    }
    if (toBool(probeRow?.[`${col}__tr_num`])) {
      return `TRY_CAST(REPLACE(REPLACE(${canon}, '.', ''), ',', '.') AS DOUBLE) AS ${esc}`;
    }
    for (const { key, expr } of DATE_FORMATS) {
      if (toBool(probeRow?.[`${col}__${key}`])) {
        return `CAST(${expr(canon)} AS DATE) AS ${esc}`;
      }
    }
    return esc;
  });

  await h.conn.query(`
    CREATE VIEW ${escId(viewName)} AS
    SELECT ${finalCols.join(', ')} FROM ${escId(rawTable)}
  `);

  return viewName;
}

/**
 * Track the raw → view mapping so `applyColumnOverrides` can rebuild
 * the typed view without re-uploading the source data.
 */
export function trackViewMapping(viewName: string, rawTable: string): void {
  rawTableMap.set(viewName, rawTable);
}

// ---------------------------------------------------------------------------
// Preview
// ---------------------------------------------------------------------------

/** Build a bounded preview (row count + column meta + first N rows). */
export async function buildPreview(
  handles: DuckDbHandles,
  tableName: string,
  limit: number,
): Promise<DatasetPreview> {
  const countResult = await handles.conn.query(
    `SELECT COUNT(*)::BIGINT AS n FROM ${escId(tableName)}`,
  );
  const countRow = countResult.toArray()[0];
  const rowCount = countRow ? Number(countRow.n) : 0;

  const schemaResult = await handles.conn.query(`DESCRIBE ${escId(tableName)}`);
  const pctCols = percentColumnsMap.get(tableName);
  const columns: ColumnMeta[] = schemaResult.toArray().map((row) => {
    const json = row.toJSON() as Record<string, unknown>;
    const name = String(json.column_name ?? '');
    const col: ColumnMeta = {
      name,
      sqlType: String(json.column_type ?? ''),
    };
    if (pctCols?.has(name)) col.displayFormat = 'percent';
    return col;
  });

  const rowsResult = await handles.conn.query(
    `SELECT * FROM ${escId(tableName)} LIMIT ${Math.max(0, Math.floor(limit))}`,
  );
  const rows = rowsResult.toArray().map((row) => toJsRowSafe(row));

  return { datasetId: tableName, rowCount, columns, rows };
}
