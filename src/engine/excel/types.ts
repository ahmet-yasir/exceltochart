/**
 * Shared types for the workbook builder split (R-3). Pulled out of the
 * orchestrator so the three sheet writers can import the input shape
 * without dragging in the orchestrator's exceljs lazy-load.
 */
import type { ChartImage, WidgetExportSpec } from '@/types/query';

export type WidgetExportData = {
  widget: WidgetExportSpec;
  rows: Array<Record<string, unknown>>;
};

export type BuildWorkbookI18n = {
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

export type BuildWorkbookInput = {
  table: {
    columns: string[];
    rows: Array<Array<unknown>>;
    /** SQL type per column (used to apply Excel date number formats). */
    columnTypes: Record<string, string>;
  };
  widgetData: WidgetExportData[];
  chartImages: Record<string, ChartImage>;
  i18n?: BuildWorkbookI18n;
};
