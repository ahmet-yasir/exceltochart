/**
 * Shared primitives for the workbook builder split (R-3).
 *
 * Style constants, cell coercion, column auto-sizing, border helpers,
 * and the numeric-format pickers used by every sheet writer. Kept
 * stateless so the table / chart-data / chart-images modules can
 * import freely without circular risk.
 */
import type * as ExcelJS from 'exceljs';

export const DATE_NUMFMT = 'dd.mm.yyyy';
export const TIMESTAMP_NUMFMT = 'dd.mm.yyyy hh:mm';

export const MIN_COL_WIDTH = 8;
export const MAX_COL_WIDTH = 50;
export const AUTO_WIDTH_SAMPLE = 5000;

/** Thin black border on all four sides — applied to every table cell. */
export const ALL_BORDERS: ExcelJS.Borders = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
} as ExcelJS.Borders;

/** Solid yellow fill applied to every header cell so column names stand out. */
export const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFFF00' },
} as ExcelJS.Fill;

const INTEGER_TYPES = new Set([
  'TINYINT',
  'SMALLINT',
  'INTEGER',
  'BIGINT',
  'HUGEINT',
  'UTINYINT',
  'USMALLINT',
  'UINTEGER',
  'UBIGINT',
]);

/**
 * Upper bound for millisecond epochs. Year 4138 in ms — anything past
 * this is treated as a microsecond epoch (DuckDB-WASM returns TIMESTAMP
 * values in μs on some builds), so we divide by 1000 to bring the
 * value back into ms before constructing the Date. Without this guard
 * `new Date(microsecondValue)` lands in the year 50000+ and Excel
 * renders garbage. R-3 from docs/audit/03-revision-targets.md.
 */
const MS_EPOCH_UPPER_BOUND = 1e14;

/** Mark a single cell as a header (bold + yellow fill). */
export function styleHeaderCell(cell: ExcelJS.Cell): void {
  cell.font = { bold: true };
  cell.fill = HEADER_FILL;
}

/**
 * Apply `ALL_BORDERS` to every cell on the rows in `[startRow, endRow]`
 * across a contiguous column window. Used by the table sheet
 * (`startCol === 1`) and by the side-by-side compare-table layout
 * (winners at col 1, losers at col 7) — the spacer between them is
 * left unbordered.
 */
export function applyTableBorders(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  endRow: number,
  colCount: number,
  startCol: number = 1,
): void {
  for (let r = startRow; r <= endRow; r++) {
    const row = sheet.getRow(r);
    for (let c = 0; c < colCount; c++) {
      row.getCell(startCol + c).border = ALL_BORDERS;
    }
  }
}

/** True for DuckDB DATE / TIMESTAMP families. */
export function isDateSqlType(sqlType: string | undefined): boolean {
  if (!sqlType) return false;
  const upper = sqlType.toUpperCase();
  return upper === 'DATE' || upper.startsWith('TIMESTAMP');
}

/** Excel number format string for a given DuckDB type. */
export function dateNumFmt(sqlType: string): string {
  return sqlType.toUpperCase().startsWith('TIMESTAMP')
    ? TIMESTAMP_NUMFMT
    : DATE_NUMFMT;
}

function isFloatSqlType(upper: string): boolean {
  return (
    upper === 'DOUBLE' ||
    upper === 'FLOAT' ||
    upper === 'REAL' ||
    upper.startsWith('DECIMAL') ||
    upper.startsWith('NUMERIC')
  );
}

/**
 * Pick a column-wide numeric Excel format based on the DuckDB type plus
 * a sample of actual cell values. Integer types always get `#,##0`.
 * Float types scan the rows: when every observed value is integer-valued
 * the format stays `#,##0` so Excel doesn't draw a stray decimal
 * separator; only when at least one fractional value appears do we
 * widen to `#,##0.##`.
 */
export function pickNumericNumFmt(
  sqlType: string | undefined,
  rows: Array<Array<unknown>>,
  colIdx: number,
): string | null {
  if (!sqlType) return null;
  const upper = sqlType.toUpperCase();
  if (INTEGER_TYPES.has(upper)) return '#,##0';
  if (!isFloatSqlType(upper)) return null;

  for (let r = 0; r < rows.length; r++) {
    const v = rows[r]?.[colIdx];
    if (typeof v === 'number' && Number.isFinite(v) && !Number.isInteger(v)) {
      return '#,##0.##';
    }
  }
  return '#,##0';
}

/**
 * Inline numeric formatter picker for *individual cells* (chart-data
 * sheet metrics, delta cells) where a column-wide scan isn't
 * available. Uses `Number.isInteger` directly. Returns `null` for
 * non-numeric values so the caller can skip setting `numFmt`.
 */
export function pickInlineNumericFmt(v: unknown): string | null {
  if (typeof v === 'number' && Number.isFinite(v)) {
    return Number.isInteger(v) ? '#,##0' : '#,##0.##';
  }
  if (typeof v === 'bigint') return '#,##0';
  return null;
}

/**
 * Same logic as {@link pickInlineNumericFmt} but for signed delta cells
 * (compare-table winners/losers) — emits a `+/-` prefix.
 */
export function pickInlineDeltaFmt(v: number): string {
  return Number.isInteger(v) ? '+#,##0;-#,##0' : '+#,##0.##;-#,##0.##';
}

/** Approximate display length of a cell value (for column auto-sizing). */
export function approxCellLen(
  v: unknown,
  isDate: boolean,
  isTimestamp: boolean,
): number {
  if (v == null) return 0;
  if (isDate) return isTimestamp ? 16 : 10;
  if (v instanceof Date) return 10;
  if (typeof v === 'number') {
    return v.toLocaleString('en-US', { maximumFractionDigits: 2 }).length;
  }
  if (typeof v === 'bigint') return v.toString().length;
  return String(v).length;
}

/**
 * Width sized to the longest displayed value in a column, with a hard
 * cap so a single 200-character cell doesn't blow out the layout.
 * Scans the first `AUTO_WIDTH_SAMPLE` rows — sufficient for typical
 * datasets and keeps the export fast on multi-million-row files.
 */
export function autoColumnWidth(
  header: string,
  rows: Array<Array<unknown>>,
  colIdx: number,
  isDate: boolean,
  isTimestamp: boolean,
): number {
  let maxLen = header.length;
  const limit = Math.min(rows.length, AUTO_WIDTH_SAMPLE);
  for (let r = 0; r < limit; r++) {
    const v = rows[r]?.[colIdx];
    const len = approxCellLen(v, isDate, isTimestamp);
    if (len > maxLen) maxLen = len;
  }
  return Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, maxLen + 2));
}

/**
 * Best-effort conversion of a DuckDB DATE/TIMESTAMP cell into a JS Date
 * so exceljs writes it as an Excel-native date (and the numFmt on the
 * column actually applies). Accepts Date instances, ms numbers, bigint
 * epochs, and microsecond epochs (guarded by {@link MS_EPOCH_UPPER_BOUND}).
 */
export function coerceToDate(v: unknown): unknown {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'number' && Number.isFinite(v)) {
    return new Date(v > MS_EPOCH_UPPER_BOUND ? v / 1000 : v);
  }
  if (typeof v === 'bigint') {
    const n = Number(v);
    return new Date(n > MS_EPOCH_UPPER_BOUND ? n / 1000 : n);
  }
  return v;
}

/** Convert any value into something `ExcelJS.Row#getCell().value` accepts. */
export function toCellValue(v: unknown): ExcelJS.CellValue {
  if (v == null) return null;
  if (typeof v === 'bigint') return Number(v);
  if (
    typeof v === 'number' ||
    typeof v === 'string' ||
    typeof v === 'boolean' ||
    v instanceof Date
  ) {
    return v;
  }
  return String(v);
}

/** Strip the `data:image/png;base64,` prefix from an image data URL. */
export function stripDataUrl(s: string): string {
  const i = s.indexOf(',');
  return i >= 0 ? s.slice(i + 1) : s;
}

/** Coerce exceljs's writeBuffer output into a plain ArrayBuffer. */
export function toArrayBuffer(buf: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (buf instanceof ArrayBuffer) return buf;
  const u8 = buf as Uint8Array;
  return u8.buffer.slice(
    u8.byteOffset,
    u8.byteOffset + u8.byteLength,
  ) as ArrayBuffer;
}
