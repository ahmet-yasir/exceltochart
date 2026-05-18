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
import {
  buildCompareDeltas,
  pivotCompareRows,
  type CompareDeltaRow,
} from '@/features/compare/pivot';
import { pivotBreakdownRows } from '@/features/breakdown/pivot';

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
    /**
     * Localized headers for compare-table blocks. `__N__` in the
     * winner/loser headers is replaced with the widget's actual top-N
     * limit before writing.
     */
    compareTableWinnersHeader?: string;
    compareTableLosersHeader?: string;
    compareTableCategoryCol?: string;
    compareTableDiffCol?: string;
    compareTablePercentCol?: string;
    /**
     * Template for the breakdown subtitle row, e.g. `"Kırılım: __COL__"`.
     * The breakdown column name replaces `__COL__` per widget.
     */
    breakdownLabel?: string;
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

/** Solid yellow fill applied to every header cell so column names stand out. */
const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FFFFFF00' },
} as ExcelJS.Fill;

/** Mark a single cell as a header (bold + yellow fill). */
function styleHeaderCell(cell: ExcelJS.Cell): void {
  cell.font = { bold: true };
  cell.fill = HEADER_FILL;
}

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
  const headerRow = sheet.getRow(1);
  for (let c = 1; c <= table.columns.length; c++) {
    styleHeaderCell(headerRow.getCell(c));
  }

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

    if (wd.widget.kind === 'compare-table') {
      cursor = writeCompareTableBlock(sheet, wd, cursor, trackWidth, input);
      cursor++;
      continue;
    }

    // Breakdown widgets ("seri kırılımı"): pivot rows into a
    // categories × series matrix so each breakdown value is its own
    // column. This matches the on-screen bar / line layout exactly, so
    // the exported block is one click away from being re-charted in
    // Excel. Compare-mode is forbidden alongside breakdown (the spec
    // builder enforces it), so the two branches never overlap.
    if (wd.widget.breakdownBy) {
      cursor = writeBreakdownBlock(sheet, wd, cursor, trackWidth, input);
      cursor++;
      continue;
    }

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
      styleHeaderCell(cell);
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

/**
 * Render a breakdown-enabled bar / line widget on the chart-data sheet
 * as a categories × series pivot: one row per primary category, one
 * column per top-N breakdown value. Layout mirrors the on-screen chart
 * exactly so the block can be re-charted in Excel with one click.
 *
 * The subtitle row "Kırılım: <col>" sits between the widget title and
 * the header row so the user can see which column drove the breakdown
 * (the chart only exposes this via the legend chip colors).
 *
 * Returns the cursor row index just past the last data row; the
 * caller adds a trailing blank row before the next widget.
 */
function writeBreakdownBlock(
  sheet: ExcelJS.Worksheet,
  wd: WidgetExportData,
  startCursor: number,
  trackWidth: (i: number, len: number) => void,
  input: BuildWorkbookInput,
): number {
  const widget = wd.widget;
  const primaryCol = widget.groupByColumn;
  const breakdownCol = widget.breakdownBy!;
  const metricAlias = widget.spec.metrics[0]?.alias ?? 'metric';

  const groupIsDate = isDateSqlType(widget.groupByColumnSqlType);
  const groupIsTimestamp = (widget.groupByColumnSqlType ?? '')
    .toUpperCase()
    .startsWith('TIMESTAMP');
  const groupNumFmt = groupIsDate
    ? dateNumFmt(widget.groupByColumnSqlType ?? 'DATE')
    : null;

  const rawPrimaryLimit = widget.breakdownPrimaryLimit;
  const primaryLimit =
    rawPrimaryLimit === 0 || rawPrimaryLimit == null
      ? Infinity
      : rawPrimaryLimit;
  const pivot = pivotBreakdownRows(wd.rows, primaryCol, breakdownCol, metricAlias, {
    preserveCategoryOrder: groupIsDate,
    breakdownLimit: widget.breakdownLimit ?? 8,
    primaryLimit,
  });

  let cursor = startCursor;

  // Subtitle row: "Kırılım: <breakdownCol>". Replaces __COL__ in the
  // localized template so the same key works for tr / en. Falls back
  // to a Turkish default to match the rest of the file.
  const labelTemplate = input.i18n?.breakdownLabel ?? 'Kırılım: __COL__';
  const subtitleCell = sheet.getRow(cursor).getCell(1);
  subtitleCell.value = labelTemplate.replace('__COL__', breakdownCol);
  subtitleCell.font = { italic: true, color: { argb: 'FF666666' } };
  trackWidth(0, String(subtitleCell.value).length);
  cursor++;

  // Header row: [primaryCol, series1, series2, …]. Series names are the
  // raw breakdown values (already truncated to top-N by the pivot).
  const headers = [primaryCol, ...pivot.series.map((s) => s.name)];
  const headerRowIdx = cursor;
  const headerRow = sheet.getRow(cursor);
  headers.forEach((h, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = h;
    styleHeaderCell(cell);
    trackWidth(i, h.length);
  });
  cursor++;

  // Data rows: one per primary category. Empty cells default to 0 so
  // the block stays rectangular (the pivot already fills missing
  // combinations with 0 — see pivot.ts).
  for (let r = 0; r < pivot.categories.length; r++) {
    const row = sheet.getRow(cursor);
    const rawPrimary = pivot.categories[r];
    const primaryValue = groupIsDate ? coerceToDate(rawPrimary) : rawPrimary;
    const primaryCell = row.getCell(1);
    primaryCell.value = toCellValue(primaryValue);
    if (groupNumFmt) primaryCell.numFmt = groupNumFmt;
    trackWidth(0, approxCellLen(primaryValue, groupIsDate, groupIsTimestamp));

    pivot.series.forEach((s, i) => {
      const cell = row.getCell(i + 2);
      const v = s.data[r] ?? 0;
      cell.value = v;
      cell.numFmt = Number.isInteger(v) ? '#,##0' : '#,##0.##';
      trackWidth(i + 1, approxCellLen(v, false, false));
    });
    cursor++;
  }

  applyTableBorders(sheet, headerRowIdx, cursor - 1, headers.length);
  return cursor;
}

/** Column-span constants for the side-by-side compare-table layout. */
const COMPARE_TABLE_COLS = 5;
const COMPARE_TABLE_SPACER = 1;
const COMPARE_TABLE_LOSERS_START = COMPARE_TABLE_COLS + COMPARE_TABLE_SPACER + 1; // col 7

/**
 * Render a compare-table widget on the chart-data sheet as **two
 * tables side by side**: winners on the left (cols 1-5), a single
 * blank spacer column (col 6), losers on the right (cols 7-11). This
 * mirrors the on-screen widget layout exactly and keeps the export
 * compact vertically — important when multiple compare-table widgets
 * stack on the same sheet.
 *
 * The pivot + delta math is reused from `@/features/compare/pivot` so
 * the exported numbers match the rendered table exactly.
 *
 * Returns the cursor row index just past the last row written; the
 * caller adds a trailing blank row between widgets.
 */
function writeCompareTableBlock(
  sheet: ExcelJS.Worksheet,
  wd: WidgetExportData,
  startCursor: number,
  trackWidth: (i: number, len: number) => void,
  input: BuildWorkbookInput,
): number {
  const widget = wd.widget;
  const groupBy = widget.groupByColumn;
  const metricAlias = widget.spec.metrics[0]?.alias ?? 'metric';
  const limit = widget.compareTableLimit ?? 10;
  const labelA = widget.compare?.labelA ?? 'A';
  const labelB = widget.compare?.labelB ?? 'B';

  const i18n = input.i18n;
  const winnersHeader = (i18n?.compareTableWinnersHeader ?? 'Top __N__ kazanan')
    .replace('__N__', String(limit));
  const losersHeader = (i18n?.compareTableLosersHeader ?? 'Top __N__ kaybeden')
    .replace('__N__', String(limit));
  const categoryCol = i18n?.compareTableCategoryCol ?? 'Kategori';
  const diffCol = i18n?.compareTableDiffCol ?? 'Fark';
  const percentCol = i18n?.compareTablePercentCol ?? '% Değişim';

  const pivot = pivotCompareRows(wd.rows, groupBy, metricAlias);
  const deltas = buildCompareDeltas(pivot);
  const winners = deltas.filter((d) => d.delta > 0).slice(0, limit);
  const losers = deltas
    .filter((d) => d.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, limit);

  const columnLabels = [categoryCol, labelA, labelB, diffCol, percentCol];
  let cursor = startCursor;
  const losersStart = COMPARE_TABLE_LOSERS_START;

  // Heading row: winners label at col 1, losers label at col 7.
  const headingRow = sheet.getRow(cursor);
  const winHeadingCell = headingRow.getCell(1);
  winHeadingCell.value = winnersHeader;
  winHeadingCell.font = { bold: true, italic: true };
  const loseHeadingCell = headingRow.getCell(losersStart);
  loseHeadingCell.value = losersHeader;
  loseHeadingCell.font = { bold: true, italic: true };
  cursor++;

  // Header row: column labels for both sides.
  const headerRowIdx = cursor;
  const headerRow = sheet.getRow(cursor);
  columnLabels.forEach((h, i) => {
    const winCell = headerRow.getCell(i + 1);
    winCell.value = h;
    styleHeaderCell(winCell);
    trackWidth(i, h.length);

    const loseCell = headerRow.getCell(losersStart + i);
    loseCell.value = h;
    styleHeaderCell(loseCell);
    trackWidth(losersStart - 1 + i, h.length);
  });
  cursor++;

  // Data rows: parallel rows, winners cols 1-5, losers cols 7-11.
  const rowCount = Math.max(winners.length, losers.length);
  for (let i = 0; i < rowCount; i++) {
    const row = sheet.getRow(cursor);
    const w = winners[i];
    const l = losers[i];
    if (w) writeDeltaCells(row, 1, w, trackWidth);
    if (l) writeDeltaCells(row, losersStart, l, trackWidth);
    cursor++;
  }

  if (rowCount === 0) {
    // Both sides empty (e.g. all deltas are zero). One dash row keeps
    // the block visible so the user sees the widget was processed.
    const emptyRow = sheet.getRow(cursor);
    emptyRow.getCell(1).value = '—';
    emptyRow.getCell(losersStart).value = '—';
    cursor++;
  }

  // Borders for each sub-table independently. The spacer column stays
  // blank and unbordered so the eye picks up two distinct tables.
  const lastDataRow = cursor - 1;
  applyTableBordersRange(sheet, headerRowIdx, lastDataRow, 1, COMPARE_TABLE_COLS);
  applyTableBordersRange(
    sheet,
    headerRowIdx,
    lastDataRow,
    losersStart,
    COMPARE_TABLE_COLS,
  );
  return cursor;
}

/**
 * Apply `ALL_BORDERS` over a rectangular column window starting at
 * `startCol` and spanning `colCount` columns. Used by the side-by-side
 * compare-table layout so winners and losers each get their own
 * outlined sub-table without bordering the blank spacer column.
 */
function applyTableBordersRange(
  sheet: ExcelJS.Worksheet,
  startRow: number,
  endRow: number,
  startCol: number,
  colCount: number,
): void {
  for (let r = startRow; r <= endRow; r++) {
    const row = sheet.getRow(r);
    for (let c = 0; c < colCount; c++) {
      row.getCell(startCol + c).border = ALL_BORDERS;
    }
  }
}

/**
 * Write one delta row (category / valueA / valueB / delta / percent)
 * starting at the given column. Used by both sides of the side-by-side
 * layout.
 */
function writeDeltaCells(
  row: ExcelJS.Row,
  startCol: number,
  r: CompareDeltaRow,
  trackWidth: (i: number, len: number) => void,
): void {
  const catCell = row.getCell(startCol);
  catCell.value = r.category;
  trackWidth(startCol - 1, r.category.length);

  const aCell = row.getCell(startCol + 1);
  aCell.value = r.valueA;
  aCell.numFmt = Number.isInteger(r.valueA) ? '#,##0' : '#,##0.##';
  trackWidth(startCol, approxCellLen(r.valueA, false, false));

  const bCell = row.getCell(startCol + 2);
  bCell.value = r.valueB;
  bCell.numFmt = Number.isInteger(r.valueB) ? '#,##0' : '#,##0.##';
  trackWidth(startCol + 1, approxCellLen(r.valueB, false, false));

  const deltaCell = row.getCell(startCol + 3);
  deltaCell.value = r.delta;
  deltaCell.numFmt = Number.isInteger(r.delta) ? '+#,##0;-#,##0' : '+#,##0.##;-#,##0.##';
  trackWidth(startCol + 2, approxCellLen(r.delta, false, false));

  const pctCell = row.getCell(startCol + 4);
  pctCell.value = r.percent;
  pctCell.numFmt = r.percent == null ? '@' : '+0.0%;-0.0%';
  trackWidth(startCol + 3, 8);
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
