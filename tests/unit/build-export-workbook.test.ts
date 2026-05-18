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

  it('pivots breakdown widgets into a categories × series block on Grafik Verisi', async () => {
    const widget = makeWidget({
      title: 'Sales by month',
      groupByColumn: 'month',
      breakdownBy: 'drug',
      breakdownLimit: 8,
      breakdownPrimaryLimit: 0,
    });
    widget.spec.groupBy = ['month', 'drug'];

    const buf = await buildExportWorkbook({
      table: { columns: [], rows: [], columnTypes: {} },
      widgetData: [
        {
          widget,
          rows: [
            { month: 'Jan', drug: 'A', metric: 10 },
            { month: 'Jan', drug: 'B', metric: 5 },
            { month: 'Feb', drug: 'A', metric: 20 },
            { month: 'Feb', drug: 'B', metric: 7 },
          ],
        },
      ],
      chartImages: {},
      i18n: {
        sheetData: 'Veri',
        sheetChartData: 'Grafik Verisi',
        sheetCharts: 'Grafikler',
        noChartWidgets: 'noChart',
        periodCol: 'Dönem',
        noChartImages: 'none',
        breakdownLabel: 'Kırılım: __COL__',
      },
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Grafik Verisi')!;

    // Row 1: widget title.
    expect(sheet.getRow(1).getCell(1).value).toBe('Sales by month');
    // Row 2: breakdown subtitle with the column name substituted.
    expect(sheet.getRow(2).getCell(1).value).toBe('Kırılım: drug');
    // Row 3: headers [month, A, B] — A first because it sums to 30 > 12.
    expect(sheet.getRow(3).getCell(1).value).toBe('month');
    expect(sheet.getRow(3).getCell(2).value).toBe('A');
    expect(sheet.getRow(3).getCell(3).value).toBe('B');
    // Data rows: one per primary category, columns hold the pivoted
    // metric. With no date axis, categories sort by total metric
    // descending: Feb=27 outranks Jan=15.
    expect(sheet.getRow(4).getCell(1).value).toBe('Feb');
    expect(sheet.getRow(4).getCell(2).value).toBe(20);
    expect(sheet.getRow(4).getCell(3).value).toBe(7);
    expect(sheet.getRow(5).getCell(1).value).toBe('Jan');
    expect(sheet.getRow(5).getCell(2).value).toBe(10);
    expect(sheet.getRow(5).getCell(3).value).toBe(5);
  });

  it('writes both compare-table widgets side-by-side on Grafik Verisi', async () => {
    function makeCompareTable(
      id: string,
      title: string,
    ): WidgetExportSpec {
      const spec: QuerySpec = {
        source: 'ds1',
        filters: [],
        groupBy: ['region'],
        metrics: [{ column: 'value', aggregation: 'sum', alias: 'metric' }],
      };
      return {
        id,
        title,
        kind: 'compare-table',
        spec,
        seriesNames: { metric: 'Toplam' },
        groupByColumn: 'region',
        compareTableLimit: 3,
        compare: {
          config: {
            dateColumn: 'date',
            granularity: 'monthly',
            periodA: { year: 2024, sub: 3 },
            periodB: { year: 2023, sub: 3 },
          },
          labelA: 'Mart 2024',
          labelB: 'Mart 2023',
        },
      };
    }

    const buf = await buildExportWorkbook({
      table: { columns: [], rows: [], columnTypes: {} },
      widgetData: [
        {
          widget: makeCompareTable('ct1', 'Compare 1'),
          rows: [
            { __period__: 'A', region: 'EU', metric: 100 },
            { __period__: 'B', region: 'EU', metric: 80 },
            { __period__: 'A', region: 'US', metric: 60 },
            { __period__: 'B', region: 'US', metric: 90 },
          ],
        },
        {
          widget: makeCompareTable('ct2', 'Compare 2'),
          rows: [
            { __period__: 'A', region: 'TR', metric: 50 },
            { __period__: 'B', region: 'TR', metric: 30 },
          ],
        },
      ],
      chartImages: {},
      i18n: {
        sheetData: 'Veri',
        sheetChartData: 'Grafik Verisi',
        sheetCharts: 'Grafikler',
        noChartWidgets: 'noChart',
        periodCol: 'Dönem',
        noChartImages: 'none',
        compareTableWinnersHeader: 'Artanlar (Top __N__)',
        compareTableLosersHeader: 'Azalanlar (Top __N__)',
        compareTableCategoryCol: 'Kategori',
        compareTableDiffCol: 'Fark',
        compareTablePercentCol: '%',
      },
    });
    const wb = await loadBuffer(buf);
    const sheet = wb.getWorksheet('Grafik Verisi')!;
    // Both widget titles must appear, proving 2-of-2 widgets were written.
    const allCells: string[] = [];
    sheet.eachRow((row) => {
      row.eachCell((c) => allCells.push(String(c.value ?? '')));
    });
    expect(allCells).toContain('Compare 1');
    expect(allCells).toContain('Compare 2');
    // Side-by-side: winners heading at col 1, losers heading at col 7
    // on the same row as the first widget's heading row (row 2).
    const widget1HeadingRow = sheet.getRow(2);
    expect(widget1HeadingRow.getCell(1).value).toBe('Artanlar (Top 3)');
    expect(widget1HeadingRow.getCell(7).value).toBe('Azalanlar (Top 3)');
    // Column headers on the next row, mirrored across both tables.
    const widget1HeaderRow = sheet.getRow(3);
    expect(widget1HeaderRow.getCell(1).value).toBe('Kategori');
    expect(widget1HeaderRow.getCell(7).value).toBe('Kategori');
  });
});
