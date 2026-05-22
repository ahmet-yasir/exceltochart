/**
 * Sheet 3: "Grafikler" — PNG snapshots of each chart placed under their
 * title. Embedding native Excel charts is not supported by `exceljs`,
 * so we surface the dashboard's exact rendering as images.
 */
import type * as ExcelJS from 'exceljs';
import { stripDataUrl } from './helpers';
import type { BuildWorkbookInput } from './types';

const SHEET_CHARTS = 'Grafikler';

/**
 * Vertical space (in rows) reserved per chart on sheet 3. Image height
 * is normalized to fit ~`IMG_ROW_SPAN * 18px` so adjacent charts don't
 * overlap regardless of the source ECharts canvas size.
 */
const IMG_ROW_SPAN = 22;
const CHART_TARGET_HEIGHT = 360;
const CHART_MAX_WIDTH = 720;

export function writeChartImagesSheet(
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
