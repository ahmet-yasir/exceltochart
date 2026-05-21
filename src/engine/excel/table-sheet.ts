/**
 * Sheet 1: "Veri" — what the dashboard table is showing right now.
 * Filtered rows with value transforms applied, projected to the user's
 * visible columns. Header row is frozen and a freeze-pane plus autofilter
 * are set so the user can sort / filter inside Excel.
 */
import type * as ExcelJS from 'exceljs';
import {
  applyTableBorders,
  autoColumnWidth,
  coerceToDate,
  dateNumFmt,
  isDateSqlType,
  pickNumericNumFmt,
  styleHeaderCell,
} from './helpers';
import type { BuildWorkbookInput } from './types';

const SHEET_TABLE = 'Veri';

export function writeTableSheet(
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
