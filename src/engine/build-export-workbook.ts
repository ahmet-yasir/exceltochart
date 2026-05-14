/**
 * Build the multi-sheet Excel workbook for the dashboard export.
 *
 * Three sheets:
 *  1. **Veri** — what the dashboard table is showing right now: filtered
 *     rows with value transforms applied, projected to the user's visible
 *     columns.
 *  2. **Grafik Verisi** — for every chart widget, a small block with the
 *     group-by column and metric series the widget renders.
 *  3. **Grafikler** — PNG snapshots of each chart placed under their title.
 *     Embedding native Excel charts is not supported by `exceljs`, so we
 *     surface the dashboard's exact rendering as images.
 *
 * The function is pure with respect to the workbook: it consumes already
 * resolved data + image payloads and returns the serialized workbook.
 */
import type * as ExcelJS from 'exceljs';
import type { ChartImage, WidgetExportSpec } from '@/types/query';

export type WidgetExportData = {
  widget: WidgetExportSpec;
  rows: Array<Record<string, unknown>>;
};

export type BuildWorkbookInput = {
  table: {
    columns: string[];
    rows: Array<Array<unknown>>;
    /** SQL type per column (used to apply Excel date number formats). */
    columnTypes: Record<string, string>;
  };
  widgetData: WidgetExportData[];
  chartImages: Record<string, ChartImage>;
  i18n?: {
    sheetData: string;
    sheetChartData: string;
    sheetCharts: string;
    noChartWidgets: string;
    periodCol: string;
    noChartImages: string;
  };
};

const DATE_NUMFMT = 'dd.mm.yyyy';
const TIMESTAMP_NUMFMT = 'dd.mm.yyyy hh:mm';

/** Thin black border on all four sides — applied to every table cell. */
const ALL_BORDERS: ExcelJS.Borders = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
} as ExcelJS.Borders;

/**
 * Apply `ALL_BORDERS` to every cell on the rows in `[startRow, endRow]`,
 * but only for the first `colCount` columns (so blank columns past the
 * data block stay clean).
 */
function applyTableBorders(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  endRow: number,
  colCount: number,
): void {
  for (let r = startRow; r <= endRow; r++) {
    const row = sheet.getRow(r);
    for (let c = 1; c <= colCount; c++) {
      row.getCell(c).border = ALL_BORDERS;
    }
  }
}

/** True for DuckDB DATE / TIMESTAMP families. */
function isDateSqlType(sqlType: string | undefined): boolean {
  if (!sqlType) return false;
  const upper = sqlType.toUpperCase();
  return upper === 'DATE' || upper.startsWith('TIMESTAMP');
}

/** Excel number format string for a given DuckDB type. */
function dateNumFmt(sqlType: string): string {
  return sqlType.toUpperCase().startsWith('TIMESTAMP')
    ? TIMESTAMP_NUMFMT
    : DATE_NUMFMT;
}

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
 * Choose the numeric Excel format for a column. Integer SQL types always
 * get `#,##0`. For float types we scan the actual rows: if every value is
 * integer-valued (e.g. a DOUBLE column that happens to hold whole numbers
 * like `100`, `200`), we still use `#,##0` so Excel doesn't render a
 * trailing decimal separator. Only when at least one fractional value is
 * found do we switch to `#,##0.##`.
 */
function pickNumericNumFmt(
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

/** Approximate display length of a cell value (for column auto-sizing). */
function approxCellLen(v: unknown, isDate: boolean, isTimestamp: boolean): number {
  if (v == null) return 0;
  if (isDate) return isTimestamp ? 16 : 10;
  if (v instanceof Date) return 10;
  if (typeof v === 'number') {
    return v.toLocaleString('en-US', { maximumFractionDigits: 2 }).length;
  }
  if (typeof v === 'bigint') return v.toString().length;
  return String(v).length;
}

const MIN_COL_WIDTH = 8;
const MAX_COL_WIDTH = 50;
const AUTO_WIDTH_SAMPLE = 5000;

/**
 * Width sized to the longest displayed value in a column, with a hard cap
 * so a single 200-character cell doesn't blow out the layout. Scans the
 * first `AUTO_WIDTH_SAMPLE` rows — sufficient for typical datasets and
 * keeps the export fast on multi-million-row files.
 */
function autoColumnWidth(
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

// Defaults kept for fallback if i18n is missing
const SHEET_TABLE = 'Veri';
const SHEET_CHART_DATA = 'Grafik Verisi';
const SHEET_CHARTS = 'Grafikler';

/**
 * Vertical space (in rows) reserved per chart on sheet 3. Image height is
 * normalized to fit ~`IMG_ROW_SPAN * 18px` so adjacent charts don't
 * overlap regardless of the source ECharts canvas size.
 */
const IMG_ROW_SPAN = 22;
const CHART_TARGET_HEIGHT = 360;
const CHART_MAX_WIDTH = 720;

/**
 * `exceljs` is ~700 kB minified — lazy-loaded so it only joins the worker
 * bundle when the user actually clicks Excel export (D-026).
 */
export async function buildExportWorkbook(
  input: BuildWorkbookInput,
): Promise<ArrayBuffer> {
  const ExcelJSMod = await import('exceljs');
  const wb = new ExcelJSMod.Workbook();
  wb.creator = 'exceltochats';
  wb.created = new Date();

  writeTableSheet(wb, input);
  writeChartDataSheet(wb, input);
  writeChartImagesSheet(wb, input);

  const written = await wb.xlsx.writeBuffer();
  return toArrayBuffer(written);
}

function writeTableSheet(
  wb: ExcelJS.Workbook,
  input: BuildWorkbookInput,
): void {
  const table = input.table;
  const sheetName = input.i18n?.sheetData ?? SHEET_TABLE;
  const sheet = wb.addWorksheet(sheetName);
  if (table.columns.length === 0) return;

  sheet.addRow(table.columns);
  sheet.getRow(1).font = { bold: true };

  const dateMask = table.columns.map((c) => isDateSqlType(table.columnTypes[c]));

  for (const row of table.rows) {
    const normalized = row.map((v, i) =>
      dateMask[i] ? coerceToDate(v) : v,
    );
    sheet.addRow(normalized);
  }

  sheet.columns.forEach((col, i) => {
    const header = table.columns[i] ?? '';
    const sqlType = table.columnTypes[header];
    const isDate = dateMask[i] ?? false;
    const isTimestamp = (sqlType ?? '').toUpperCase().startsWith('TIMESTAMP');

    if (isDate) {
      col.numFmt = dateNumFmt(sqlType ?? 'DATE');
    } else {
      const fmt = pickNumericNumFmt(sqlType, table.rows, i);
      if (fmt) col.numFmt = fmt;
    }

    col.width = autoColumnWidth(
      header,
      table.rows,
      i,
      isDate,
      isTimestamp,
    );
  });

  applyTableBorders(sheet, 1, 1 + table.rows.length, table.columns.length);
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1 + table.rows.length, column: table.columns.length },
  };
}

function writeChartDataSheet(
  wb: ExcelJS.Workbook,
  input: BuildWorkbookInput,
): void {
  const widgetData = input.widgetData;
  const sheetName = input.i18n?.sheetChartData ?? SHEET_CHART_DATA;
  const sheet = wb.addWorksheet(sheetName);
  if (widgetData.length === 0) {
    sheet.getRow(1).getCell(1).value =
      input.i18n?.noChartWidgets ?? 'Panoda grafik widgetı bulunmadı.';
    return;
  }

  let cursor = 1;
  const colWidths: number[] = [];
  const trackWidth = (i: number, len: number): void => {
    colWidths[i] = Math.max(colWidths[i] ?? MIN_COL_WIDTH, len + 2);
  };

  for (const wd of widgetData) {
    const titleCell = sheet.getRow(cursor).getCell(1);
    titleCell.value = wd.widget.title;
    titleCell.font = { bold: true, size: 13 };
    cursor++;

    const isCompare = !!wd.widget.compare;
    const seriesAliases = collectSeriesAliases(wd.widget);
    // Compare-mode block: prepend a "Dönem" column (D-020). Layout
    // becomes [Period, GroupBy, ...metrics]; rows are emitted in pairs
    // grouped by the original groupBy value but already sorted A then B
    // by buildCompareSql's ORDER BY.
    const headers: string[] = isCompare
      ? [
          input.i18n?.periodCol ?? 'Dönem',
          wd.widget.groupByColumn,
          ...seriesAliases.map((a) => wd.widget.seriesNames[a] ?? a),
        ]
      : [
          wd.widget.groupByColumn,
          ...seriesAliases.map((a) => wd.widget.seriesNames[a] ?? a),
        ];
    const headerRow = sheet.getRow(cursor);
    headers.forEach((h, i) => {
      const cell = headerRow.getCell(i + 1);
      cell.value = h;
      cell.font = { bold: true };
      trackWidth(i, h.length);
    });
    cursor++;

    const groupIsDate = isDateSqlType(wd.widget.groupByColumnSqlType);
    const groupIsTimestamp = (wd.widget.groupByColumnSqlType ?? '')
      .toUpperCase()
      .startsWith('TIMESTAMP');
    const groupNumFmt = groupIsDate
      ? dateNumFmt(wd.widget.groupByColumnSqlType ?? 'DATE')
      : null;

    const blockHeaderRowIdx = cursor - 1;
    const periodColOffset = isCompare ? 1 : 0;
    const labelA = wd.widget.compare?.labelA ?? '';
    const labelB = wd.widget.compare?.labelB ?? '';

    for (const r of wd.rows) {
      const row = sheet.getRow(cursor);

      if (isCompare) {
        const periodCell = row.getCell(1);
        const periodTag = r['__period__'];
        const periodLabel =
          periodTag === 'A' ? labelA : periodTag === 'B' ? labelB : '';
        periodCell.value = periodLabel;
        trackWidth(0, periodLabel.length);
      }

      const groupCell = row.getCell(1 + periodColOffset);
      const raw = r[wd.widget.groupByColumn];
      const groupValue = groupIsDate ? coerceToDate(raw) : raw;
      groupCell.value = toCellValue(groupValue);
      if (groupNumFmt) groupCell.numFmt = groupNumFmt;
      trackWidth(
        periodColOffset,
        approxCellLen(groupValue, groupIsDate, groupIsTimestamp),
      );

      seriesAliases.forEach((alias, i) => {
        const seriesCell = row.getCell(i + 2 + periodColOffset);
        const sv = r[alias];
        seriesCell.value = toCellValue(sv);
        if (typeof sv === 'number' && Number.isFinite(sv)) {
          seriesCell.numFmt = Number.isInteger(sv) ? '#,##0' : '#,##0.##';
        } else if (typeof sv === 'bigint') {
          seriesCell.numFmt = '#,##0';
        }
        trackWidth(i + 1 + periodColOffset, approxCellLen(sv, false, false));
      });
      cursor++;
    }

    applyTableBorders(sheet, blockHeaderRowIdx, cursor - 1, headers.length);

    cursor++;
  }

  sheet.columns.forEach((col, i) => {
    const w = colWidths[i] ?? MIN_COL_WIDTH;
    col.width = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, w));
  });
}

function writeChartImagesSheet(
  wb: ExcelJS.Workbook,
  input: BuildWorkbookInput,
): void {
  const widgetData = input.widgetData;
  const images = input.chartImages;
  const sheetName = input.i18n?.sheetCharts ?? SHEET_CHARTS;
  const sheet = wb.addWorksheet(sheetName);
  sheet.getColumn(1).width = 4;

  const widgetsWithImage = widgetData.filter((wd) => images[wd.widget.id]);
  if (widgetsWithImage.length === 0) {
    sheet.getRow(1).getCell(2).value =
      input.i18n?.noChartImages ?? 'Hazır grafik bulunmadı. Önce panoda widget ekleyin.';
    return;
  }

  let topRow = 0;
  for (const wd of widgetsWithImage) {
    const img = images[wd.widget.id]!;
    const titleCell = sheet.getRow(topRow + 1).getCell(2);
    titleCell.value = wd.widget.title;
    titleCell.font = { bold: true, size: 13 };

    const id = wb.addImage({
      base64: stripDataUrl(img.dataUrl),
      extension: 'png',
    });

    const aspect =
      img.width > 0 && img.height > 0 ? img.width / img.height : 16 / 9;
    let drawW = Math.min(CHART_MAX_WIDTH, img.width);
    let drawH = drawW / aspect;
    if (drawH > CHART_TARGET_HEIGHT) {
      drawH = CHART_TARGET_HEIGHT;
      drawW = drawH * aspect;
    }

    sheet.addImage(id, {
      tl: { col: 1, row: topRow + 1.5 },
      ext: { width: Math.round(drawW), height: Math.round(drawH) },
    });

    topRow += IMG_ROW_SPAN;
  }
}

function collectSeriesAliases(widget: WidgetExportSpec): string[] {
  const aliases = ['metric'];
  for (const k of Object.keys(widget.seriesNames)) {
    if (k !== 'metric' && !aliases.includes(k)) aliases.push(k);
  }
  return aliases;
}

function toCellValue(v: unknown): ExcelJS.CellValue {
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

/**
 * Best-effort conversion of a DuckDB DATE/TIMESTAMP cell into a JS Date so
 * exceljs writes it as an Excel-native date (and the numFmt on the column
 * actually applies). DuckDB-WASM may return Date instances, ms numbers, or
 * bigint epochs depending on the underlying Arrow type — we accept all
 * three and leave anything else as-is.
 */
function coerceToDate(v: unknown): unknown {
  if (v == null) return null;
  if (v instanceof Date) return v;
  if (typeof v === 'number' && Number.isFinite(v)) return new Date(v);
  if (typeof v === 'bigint') return new Date(Number(v));
  return v;
}

function stripDataUrl(s: string): string {
  const i = s.indexOf(',');
  return i >= 0 ? s.slice(i + 1) : s;
}

function toArrayBuffer(buf: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (buf instanceof ArrayBuffer) return buf;
  const u8 = buf as Uint8Array;
  return u8.buffer.slice(
    u8.byteOffset,
    u8.byteOffset + u8.byteLength,
  ) as ArrayBuffer;
}
