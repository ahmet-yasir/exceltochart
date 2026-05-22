/**
 * Sheet 2: "Grafik Verisi" — for every chart widget, a small block with
 * the group-by column and metric series the widget renders. Compare-mode
 * widgets get a leading "Dönem" column; breakdown widgets pivot into a
 * categories × series matrix; compare-table widgets render as two
 * side-by-side winner / loser tables.
 */
import type * as ExcelJS from 'exceljs';
import type { WidgetExportSpec } from '@/types/query';
import {
  buildCompareDeltas,
  pivotCompareRows,
  type CompareDeltaRow,
} from '@/engine/pivots/compare';
import { pivotBreakdownRows } from '@/engine/pivots/breakdown';
import {
  applyTableBorders,
  approxCellLen,
  coerceToDate,
  dateNumFmt,
  isDateSqlType,
  MIN_COL_WIDTH,
  MAX_COL_WIDTH,
  pickInlineDeltaFmt,
  pickInlineNumericFmt,
  styleHeaderCell,
  toCellValue,
} from './helpers';
import type { BuildWorkbookInput, WidgetExportData } from './types';

const SHEET_CHART_DATA = 'Grafik Verisi';

/** Column-span constants for the side-by-side compare-table layout. */
const COMPARE_TABLE_COLS = 5;
const COMPARE_TABLE_SPACER = 1;
const COMPARE_TABLE_LOSERS_START = COMPARE_TABLE_COLS + COMPARE_TABLE_SPACER + 1; // col 7

export function writeChartDataSheet(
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

    if (wd.widget.breakdownBy) {
      cursor = writeBreakdownBlock(sheet, wd, cursor, trackWidth, input);
      cursor++;
      continue;
    }

    cursor = writeStandardBlock(sheet, wd, cursor, trackWidth, input);
    cursor++;
  }

  sheet.columns.forEach((col, i) => {
    const w = colWidths[i] ?? MIN_COL_WIDTH;
    col.width = Math.min(MAX_COL_WIDTH, Math.max(MIN_COL_WIDTH, w));
  });
}

/**
 * Standard chart block (single-axis bar / line / pie). Layout becomes
 * `[GroupBy, ...metrics]` in normal mode and `[Period, GroupBy, ...metrics]`
 * in compare mode. Returns the row index just past the last data row.
 */
function writeStandardBlock(
  sheet: ExcelJS.Worksheet,
  wd: WidgetExportData,
  startCursor: number,
  trackWidth: (i: number, len: number) => void,
  input: BuildWorkbookInput,
): number {
  let cursor = startCursor;
  const isCompare = !!wd.widget.compare;
  const seriesAliases = collectSeriesAliases(wd.widget);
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
      const fmt = pickInlineNumericFmt(sv);
      if (fmt) seriesCell.numFmt = fmt;
      trackWidth(i + 1 + periodColOffset, approxCellLen(sv, false, false));
    });
    cursor++;
  }

  applyTableBorders(sheet, blockHeaderRowIdx, cursor - 1, headers.length);
  return cursor;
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

  const labelTemplate = input.i18n?.breakdownLabel ?? 'Kırılım: __COL__';
  const subtitleCell = sheet.getRow(cursor).getCell(1);
  subtitleCell.value = labelTemplate.replace('__COL__', breakdownCol);
  subtitleCell.font = { italic: true, color: { argb: 'FF666666' } };
  trackWidth(0, String(subtitleCell.value).length);
  cursor++;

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
      cell.numFmt = pickInlineNumericFmt(v) ?? '#,##0';
      trackWidth(i + 1, approxCellLen(v, false, false));
    });
    cursor++;
  }

  applyTableBorders(sheet, headerRowIdx, cursor - 1, headers.length);
  return cursor;
}

/**
 * Render a compare-table widget on the chart-data sheet as **two
 * tables side by side**: winners on the left (cols 1-5), a single
 * blank spacer column (col 6), losers on the right (cols 7-11). This
 * mirrors the on-screen widget layout exactly and keeps the export
 * compact vertically — important when multiple compare-table widgets
 * stack on the same sheet.
 *
 * The pivot + delta math is reused from `@/engine/pivots/compare` so
 * the exported numbers match the rendered table exactly.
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

  const headingRow = sheet.getRow(cursor);
  const winHeadingCell = headingRow.getCell(1);
  winHeadingCell.value = winnersHeader;
  winHeadingCell.font = { bold: true, italic: true };
  const loseHeadingCell = headingRow.getCell(losersStart);
  loseHeadingCell.value = losersHeader;
  loseHeadingCell.font = { bold: true, italic: true };
  cursor++;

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
    const emptyRow = sheet.getRow(cursor);
    emptyRow.getCell(1).value = '—';
    emptyRow.getCell(losersStart).value = '—';
    cursor++;
  }

  const lastDataRow = cursor - 1;
  applyTableBorders(sheet, headerRowIdx, lastDataRow, COMPARE_TABLE_COLS, 1);
  applyTableBorders(
    sheet,
    headerRowIdx,
    lastDataRow,
    COMPARE_TABLE_COLS,
    losersStart,
  );
  return cursor;
}

/**
 * Write one delta row (category / valueA / valueB / delta / percent)
 * starting at the given column. Used by both sides of the side-by-side
 * compare-table layout.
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
  aCell.numFmt = pickInlineNumericFmt(r.valueA) ?? '#,##0';
  trackWidth(startCol, approxCellLen(r.valueA, false, false));

  const bCell = row.getCell(startCol + 2);
  bCell.value = r.valueB;
  bCell.numFmt = pickInlineNumericFmt(r.valueB) ?? '#,##0';
  trackWidth(startCol + 1, approxCellLen(r.valueB, false, false));

  const deltaCell = row.getCell(startCol + 3);
  deltaCell.value = r.delta;
  deltaCell.numFmt = pickInlineDeltaFmt(r.delta);
  trackWidth(startCol + 2, approxCellLen(r.delta, false, false));

  const pctCell = row.getCell(startCol + 4);
  pctCell.value = r.percent;
  pctCell.numFmt = r.percent == null ? '@' : '+0.0%;-0.0%';
  trackWidth(startCol + 3, 8);
}

function collectSeriesAliases(widget: WidgetExportSpec): string[] {
  const aliases = ['metric'];
  for (const k of Object.keys(widget.seriesNames)) {
    if (k !== 'metric' && !aliases.includes(k)) aliases.push(k);
  }
  return aliases;
}
