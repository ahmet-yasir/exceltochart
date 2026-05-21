/**
 * Build the multi-sheet Excel workbook for the dashboard export.
 *
 * This module is a thin orchestrator after R-3 (audit revisions): it
 * lazy-loads `exceljs` and delegates to three sheet writers under
 * `engine/excel/`:
 *
 *  1. **Veri** (`table-sheet.ts`) — what the dashboard table is showing
 *     right now: filtered rows with value transforms applied,
 *     projected to the user's visible columns.
 *  2. **Grafik Verisi** (`chart-data-sheet.ts`) — for every chart
 *     widget, a small block with the group-by column and metric
 *     series the widget renders.
 *  3. **Grafikler** (`chart-images-sheet.ts`) — PNG snapshots of each
 *     chart placed under their title.
 *
 * The shared style constants, cell coercion, column auto-sizing,
 * border helpers, and numeric-format pickers live in
 * `engine/excel/helpers.ts`. Input / output types live in
 * `engine/excel/types.ts` (re-exported here for backwards
 * compatibility with existing import sites).
 */
import { writeTableSheet } from './excel/table-sheet';
import { writeChartDataSheet } from './excel/chart-data-sheet';
import { writeChartImagesSheet } from './excel/chart-images-sheet';
import { toArrayBuffer } from './excel/helpers';
import type {
  BuildWorkbookInput,
  WidgetExportData,
} from './excel/types';

export type { BuildWorkbookInput, WidgetExportData };

/**
 * `exceljs` is ~700 kB minified — lazy-loaded so it only joins the
 * worker bundle when the user actually clicks Excel export (D-026).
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
