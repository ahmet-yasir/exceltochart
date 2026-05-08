import { describe, it, expect } from 'vitest';
import { Buffer } from 'node:buffer';
import ExcelJS from 'exceljs';
import { buildExportWorkbook } from '@/engine/build-export-workbook';
import type { QuerySpec, WidgetExportSpec } from '@/types/query';

const TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=';

function makeWidget(over: Partial<WidgetExportSpec> = {}): WidgetExportSpec {
  const spec: QuerySpec = {
    source: 'ds1',
    filters: [],
    groupBy: ['category'],
    metrics: [{ column: 'value', aggregation: 'sum', alias: 'metric' }],
  };
  return {
    id: 'w1',
    title: 'Widget 1',
    kind: 'bar',
    spec,
    seriesNames: { metric: 'Toplam' },
    groupByColumn: 'category',
    ...over,
  };
}

async function loadBuffer(buf: ArrayBuffer): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  // jszip in jsdom can be picky about ArrayBuffer realms — wrapping in a
  // Node Buffer (a Uint8Array subclass) sidesteps the type check.
  await wb.xlsx.load(Buffer.from(buf) as unknown as ArrayBuffer);
  return wb;
}

describe('buildExportWorkbook', () => {
  it('creates the three expected sheets in order', async () => {
    const buf = await buildExportWorkbook({
      table: { columns: ['a'], rows: [[1]], columnTypes: { a: 'INTEGER' } },
      widgetData: [],
      chartImages: {},
    });
    const wb = await loadBuffer(buf);
    expect(wb.worksheets.map((s) => s.name)).toEqual([
      'Veri',
      'Grafik Verisi',
      'Grafikler',
    ]);
  });

  it('writes table headers and rows on sheet 1, with bold header row', async () => {
    const buf = await buildExportWorkbook({
      table: {
        columns: ['Ad', 'Yaş'],
        rows: [
          ['Ali', 30],
          ['Veli', 25],
        ],
        columnTypes: { Ad: 'VARCHAR', Yaş: 'INTEGER' },
      },
      widgetData: [],
      chartImages: {},
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Veri')!;
    expect(sheet.getRow(1).getCell(1).value).toBe('Ad');
    expect(sheet.getRow(1).getCell(2).value).toBe('Yaş');
    expect(sheet.getRow(1).getCell(1).font?.bold).toBe(true);
    expect(sheet.getRow(2).getCell(1).value).toBe('Ali');
    expect(sheet.getRow(3).getCell(2).value).toBe(25);
  });

  it('applies the integer Excel format to integer columns', async () => {
    const buf = await buildExportWorkbook({
      table: {
        columns: ['n'],
        rows: [[1000], [2000]],
        columnTypes: { n: 'INTEGER' },
      },
      widgetData: [],
      chartImages: {},
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Veri')!;
    expect(sheet.getColumn(1).numFmt).toBe('#,##0');
  });

  it('applies the date format to DATE columns and writes a Date instance', async () => {
    const ts = Date.UTC(2024, 0, 15);
    const buf = await buildExportWorkbook({
      table: {
        columns: ['d'],
        rows: [[ts]],
        columnTypes: { d: 'DATE' },
      },
      widgetData: [],
      chartImages: {},
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Veri')!;
    expect(sheet.getColumn(1).numFmt).toBe('dd.mm.yyyy');
    const cell = sheet.getRow(2).getCell(1).value;
    expect(cell).toBeInstanceOf(Date);
  });

  it('writes one chart-data block per widget with title, headers, and rows', async () => {
    const widget = makeWidget({ title: 'Bar 1' });
    const buf = await buildExportWorkbook({
      table: { columns: [], rows: [], columnTypes: {} },
      widgetData: [
        {
          widget,
          rows: [
            { category: 'A', metric: 100 },
            { category: 'B', metric: 200 },
          ],
        },
      ],
      chartImages: {},
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Grafik Verisi')!;
    expect(sheet.getRow(1).getCell(1).value).toBe('Bar 1');
    expect(sheet.getRow(2).getCell(1).value).toBe('category');
    expect(sheet.getRow(2).getCell(2).value).toBe('Toplam');
    expect(sheet.getRow(3).getCell(1).value).toBe('A');
    expect(sheet.getRow(3).getCell(2).value).toBe(100);
    expect(sheet.getRow(4).getCell(1).value).toBe('B');
    expect(sheet.getRow(4).getCell(2).value).toBe(200);
  });

  it('emits multiple metric series in the order they appear in seriesNames', async () => {
    const widget = makeWidget({
      seriesNames: { metric: 'Toplam', metric_1: 'Ortalama' },
    });
    const buf = await buildExportWorkbook({
      table: { columns: [], rows: [], columnTypes: {} },
      widgetData: [
        {
          widget,
          rows: [{ category: 'A', metric: 10, metric_1: 5 }],
        },
      ],
      chartImages: {},
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Grafik Verisi')!;
    expect(sheet.getRow(2).getCell(2).value).toBe('Toplam');
    expect(sheet.getRow(2).getCell(3).value).toBe('Ortalama');
    expect(sheet.getRow(3).getCell(2).value).toBe(10);
    expect(sheet.getRow(3).getCell(3).value).toBe(5);
  });

  it('embeds one image per widget on sheet 3 with the widget title above it', async () => {
    const widget = makeWidget({ title: 'Chart 1' });
    const buf = await buildExportWorkbook({
      table: { columns: [], rows: [], columnTypes: {} },
      widgetData: [{ widget, rows: [] }],
      chartImages: {
        w1: { dataUrl: TINY_PNG, width: 200, height: 100 },
      },
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Grafikler')!;
    expect(sheet.getRow(1).getCell(2).value).toBe('Chart 1');
    expect(sheet.getImages().length).toBe(1);
  });

  it('skips widgets without a chart image on sheet 3', async () => {
    const wA = makeWidget({ id: 'wA', title: 'A' });
    const wB = makeWidget({ id: 'wB', title: 'B' });
    const buf = await buildExportWorkbook({
      table: { columns: [], rows: [], columnTypes: {} },
      widgetData: [
        { widget: wA, rows: [] },
        { widget: wB, rows: [] },
      ],
      chartImages: {
        wB: { dataUrl: TINY_PNG, width: 100, height: 100 },
      },
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Grafikler')!;
    expect(sheet.getImages().length).toBe(1);
    expect(sheet.getRow(1).getCell(2).value).toBe('B');
  });

  it('shows placeholder text on chart sheets when no widgets are present', async () => {
    const buf = await buildExportWorkbook({
      table: { columns: ['a'], rows: [[1]], columnTypes: { a: 'INTEGER' } },
      widgetData: [],
      chartImages: {},
    });
    const wb = await loadBuffer(buf);
    expect(String(wb.getWorksheet('Grafik Verisi')!.getRow(1).getCell(1).value)).toContain(
      'grafik',
    );
    expect(String(wb.getWorksheet('Grafikler')!.getRow(1).getCell(2).value)).toContain(
      'grafik',
    );
  });

  it('freezes the header row and enables an autoFilter on sheet 1', async () => {
    const buf = await buildExportWorkbook({
      table: {
        columns: ['a', 'b'],
        rows: [[1, 2]],
        columnTypes: { a: 'INTEGER', b: 'INTEGER' },
      },
      widgetData: [],
      chartImages: {},
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Veri')!;
    expect(sheet.views?.[0]?.state).toBe('frozen');
    expect(sheet.autoFilter).toBeTruthy();
  });
});
