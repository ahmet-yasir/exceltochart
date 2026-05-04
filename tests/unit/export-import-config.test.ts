import { describe, expect, it } from 'vitest';
import type { DashboardConfig } from '@/types/dashboard-config';
import { CONFIG_VERSION } from '@/types/dashboard-config';
import type { WidgetConfig } from '@/types/widget';
import type { ColumnMeta } from '@/types/dataset';
import {
  buildConfig,
  serializeConfig,
} from '@/features/save-load/export-config';
import {
  applyImport,
  parseConfig,
  planImport,
} from '@/features/save-load/import-config';

const col = (name: string, sqlType: string = 'VARCHAR'): ColumnMeta => ({
  name,
  sqlType,
});

const widget = (over: Partial<WidgetConfig> = {}): WidgetConfig => ({
  id: 'w1',
  datasetId: 'source-ds',
  mode: 'normal',
  kind: 'bar',
  title: 'By Region',
  groupBy: 'region',
  metric: { column: 'revenue', aggregation: 'sum' },
  ...over,
});

function baseConfig(over: Partial<DashboardConfig> = {}): DashboardConfig {
  const built = buildConfig({
    currentColumns: [col('region'), col('revenue', 'DOUBLE'), col('year', 'BIGINT')],
    modes: {
      normal: {
        widgets: [widget()],
        pinnedFilters: ['region'],
        layouts: {
          kpi: [],
          chart: [{ i: 'w1', x: 0, y: 0, w: 4, h: 3 }],
        },
      },
      compare: {
        widgets: [],
        pinnedFilters: [],
        layouts: { kpi: [], chart: [] },
      },
    },
    columnOverrides: { year: { type: 'text' } },
    valueGroupings: {
      region: {
        kind: 'map',
        column: 'region',
        mapping: { ist: 'Istanbul' },
        fallback: 'as_is',
      },
    },
    compareConfig: null,
  });
  return { ...built, ...over };
}

describe('buildConfig / serializeConfig', () => {
  it('produces a versioned DTO with cloned arrays', () => {
    const c = baseConfig();
    expect(c.version).toBe(CONFIG_VERSION);
    expect(c.modes.normal.widgets).toHaveLength(1);
    expect(c.modes.normal.widgets[0]!.datasetId).toBe('__EXPORTED__');
    expect(c.modes.compare.widgets).toHaveLength(0);
  });

  it('serializes to parseable JSON', () => {
    const c = baseConfig();
    const json = serializeConfig(c);
    expect(() => JSON.parse(json)).not.toThrow();
    expect(json).toContain(`"version": ${CONFIG_VERSION}`);
  });

  it('exportedAt is a valid ISO string', () => {
    const c = baseConfig();
    expect(Number.isNaN(Date.parse(c.exportedAt))).toBe(false);
  });

  it('serializes a saved compareConfig when supplied', () => {
    const c = buildConfig({
      currentColumns: [col('order_date', 'DATE')],
      modes: {
        normal: { widgets: [], pinnedFilters: [], layouts: { kpi: [], chart: [] } },
        compare: { widgets: [], pinnedFilters: [], layouts: { kpi: [], chart: [] } },
      },
      columnOverrides: {},
      valueGroupings: {},
      compareConfig: {
        datasetId: 'source-ds',
        dateColumn: 'order_date',
        granularity: 'monthly',
        periodA: { year: 2025, sub: 3 },
        periodB: { year: 2024, sub: 3 },
        updatedAt: 12345,
      },
    });
    expect(c.compareConfig).toMatchObject({
      dateColumn: 'order_date',
      granularity: 'monthly',
      periodA: { year: 2025, sub: 3 },
      periodB: { year: 2024, sub: 3 },
    });
    // datasetId + updatedAt are intentionally stripped — they're rebound on import.
    expect(c.compareConfig as unknown as Record<string, unknown>).not.toHaveProperty('datasetId');
    expect(c.compareConfig as unknown as Record<string, unknown>).not.toHaveProperty('updatedAt');
  });
});

describe('parseConfig', () => {
  it('round-trips a built config', () => {
    const c = baseConfig();
    const parsed = parseConfig(serializeConfig(c));
    expect(parsed).toEqual(c);
  });

  it('rejects invalid JSON', () => {
    expect(() => parseConfig('{not json')).toThrow(/JSON/);
  });

  it('rejects non-object payloads', () => {
    expect(() => parseConfig('null')).toThrow(/JSON nesnesi/);
    expect(() => parseConfig('42')).toThrow(/JSON nesnesi/);
  });

  it('rejects unknown version', () => {
    const c = baseConfig();
    const broken = { ...c, version: 99 };
    expect(() => parseConfig(JSON.stringify(broken))).toThrow(/Desteklenmeyen/);
  });

  it('rejects v2 missing required fields', () => {
    const c = baseConfig();
    const { modes: _drop, ...rest } = c;
    void _drop;
    expect(() => parseConfig(JSON.stringify(rest))).toThrow(/eksik alan/);
  });

  it('migrates a v1 (legacy single-mode) bundle into v2 modes.normal', () => {
    const legacy = {
      version: 1,
      exportedAt: new Date().toISOString(),
      sourceColumns: [col('region')],
      widgets: [widget()],
      pinnedFilters: ['region'],
      columnOverrides: {},
      valueGroupings: {},
      layouts: { kpi: [], chart: [{ i: 'w1', x: 0, y: 0, w: 4, h: 3 }] },
    };
    const parsed = parseConfig(JSON.stringify(legacy));
    expect(parsed.version).toBe(CONFIG_VERSION);
    expect(parsed.modes.normal.widgets).toHaveLength(1);
    expect(parsed.modes.normal.pinnedFilters).toEqual(['region']);
    expect(parsed.modes.compare.widgets).toEqual([]);
    expect(parsed.compareConfig).toBeNull();
  });
});

describe('planImport', () => {
  it('auto-resolves columns present verbatim', () => {
    const c = baseConfig();
    const plan = planImport(c, [col('region'), col('revenue', 'DOUBLE'), col('year', 'BIGINT')]);
    expect(plan.needsReview).toHaveLength(0);
    const names = plan.autoResolved.map((r) => (r.kind === 'map' ? r.from : r.from));
    expect(names.sort()).toEqual(['region', 'revenue', 'year']);
  });

  it('returns candidates for missing columns', () => {
    const c = baseConfig();
    const plan = planImport(c, [col('Region'), col('Revenues', 'DOUBLE'), col('yr', 'BIGINT')]);
    expect(plan.autoResolved).toHaveLength(0);
    expect(plan.needsReview).toHaveLength(3);
    const regionReview = plan.needsReview.find((r) => r.source.name === 'region')!;
    expect(regionReview.candidates[0]!.column.name).toBe('Region');
  });

  it('leaves candidates empty when nothing is similar', () => {
    const c = baseConfig();
    const plan = planImport(c, [col('totally_unrelated')]);
    const missing = plan.needsReview.find((r) => r.source.name === 'revenue')!;
    expect(missing.candidates).toHaveLength(0);
  });

  it('also collects columns referenced by the compare slice and compareConfig', () => {
    const c = buildConfig({
      currentColumns: [col('order_date', 'DATE'), col('region')],
      modes: {
        normal: { widgets: [], pinnedFilters: [], layouts: { kpi: [], chart: [] } },
        compare: {
          widgets: [
            widget({ id: 'cw', mode: 'compare', groupBy: 'region', metric: { column: 'amount', aggregation: 'sum' } }),
          ],
          pinnedFilters: ['region'],
          layouts: { kpi: [], chart: [] },
        },
      },
      columnOverrides: {},
      valueGroupings: {},
      compareConfig: {
        datasetId: 'source-ds',
        dateColumn: 'order_date',
        granularity: 'monthly',
        periodA: { year: 2025, sub: 3 },
        periodB: { year: 2024, sub: 3 },
        updatedAt: 0,
      },
    });
    const plan = planImport(c, [col('order_date', 'DATE'), col('region'), col('amount', 'DOUBLE')]);
    const auto = plan.autoResolved.map((r) => r.from).sort();
    expect(auto).toEqual(['amount', 'order_date', 'region']);
  });
});

describe('applyImport', () => {
  it('remaps widget columns and assigns the target datasetId per mode', () => {
    const c = baseConfig();
    const result = applyImport(
      c,
      [
        { kind: 'map', from: 'region', to: 'Region' },
        { kind: 'map', from: 'revenue', to: 'Revenues' },
        { kind: 'map', from: 'year', to: 'yr' },
      ],
      'target-ds',
    );
    expect(result.modes.normal.widgets).toHaveLength(1);
    const w = result.modes.normal.widgets[0]!;
    expect(w.datasetId).toBe('target-ds');
    expect(w.mode).toBe('normal');
    expect(w.groupBy).toBe('Region');
    expect(w.metric.column).toBe('Revenues');
  });

  it('drops widgets whose required column was skipped', () => {
    const c = baseConfig();
    const result = applyImport(
      c,
      [
        { kind: 'skip', from: 'revenue' },
        { kind: 'map', from: 'region', to: 'region' },
        { kind: 'map', from: 'year', to: 'year' },
      ],
      'target-ds',
    );
    expect(result.modes.normal.widgets).toHaveLength(0);
    expect(result.droppedWidgets).toHaveLength(1);
    expect(result.droppedWidgets[0]!.reason).toContain('revenue');
  });

  it('remaps pinned filters, overrides, and value groupings', () => {
    const c = baseConfig();
    const result = applyImport(
      c,
      [
        { kind: 'map', from: 'region', to: 'Region' },
        { kind: 'map', from: 'revenue', to: 'Revenues' },
        { kind: 'map', from: 'year', to: 'yr' },
      ],
      'target-ds',
    );
    expect(result.modes.normal.pinnedFilters).toEqual(['Region']);
    expect(Object.keys(result.columnOverrides)).toEqual(['yr']);
    expect(Object.keys(result.valueGroupings)).toEqual(['Region']);
    const transform = result.valueGroupings.Region!;
    expect(transform.column).toBe('Region');
  });

  it('filters layout items down to surviving widgets', () => {
    const c = baseConfig({
      modes: {
        normal: {
          widgets: [widget()],
          pinnedFilters: ['region'],
          layouts: {
            kpi: [],
            chart: [
              { i: 'w1', x: 0, y: 0, w: 4, h: 3 },
              { i: 'orphan', x: 4, y: 0, w: 4, h: 3 },
            ],
          },
        },
        compare: {
          widgets: [],
          pinnedFilters: [],
          layouts: { kpi: [], chart: [] },
        },
      },
    });
    const result = applyImport(
      c,
      [
        { kind: 'map', from: 'region', to: 'region' },
        { kind: 'map', from: 'revenue', to: 'revenue' },
        { kind: 'map', from: 'year', to: 'year' },
      ],
      'target-ds',
    );
    expect(result.modes.normal.layouts.chart.map((i) => i.i)).toEqual(['w1']);
  });

  it('remaps the compare-mode date column when the user maps it', () => {
    const c = buildConfig({
      currentColumns: [col('order_date', 'DATE')],
      modes: {
        normal: { widgets: [], pinnedFilters: [], layouts: { kpi: [], chart: [] } },
        compare: { widgets: [], pinnedFilters: [], layouts: { kpi: [], chart: [] } },
      },
      columnOverrides: {},
      valueGroupings: {},
      compareConfig: {
        datasetId: 'source-ds',
        dateColumn: 'order_date',
        granularity: 'yearly',
        periodA: { year: 2025 },
        periodB: { year: 2024 },
        updatedAt: 0,
      },
    });
    const result = applyImport(
      c,
      [{ kind: 'map', from: 'order_date', to: 'OrderDate' }],
      'target-ds',
    );
    expect(result.compareConfig?.dateColumn).toBe('OrderDate');
  });

  it('drops the compare config when the user skipped its date column', () => {
    const c = buildConfig({
      currentColumns: [col('order_date', 'DATE')],
      modes: {
        normal: { widgets: [], pinnedFilters: [], layouts: { kpi: [], chart: [] } },
        compare: { widgets: [], pinnedFilters: [], layouts: { kpi: [], chart: [] } },
      },
      columnOverrides: {},
      valueGroupings: {},
      compareConfig: {
        datasetId: 'source-ds',
        dateColumn: 'order_date',
        granularity: 'yearly',
        periodA: { year: 2025 },
        periodB: { year: 2024 },
        updatedAt: 0,
      },
    });
    const result = applyImport(
      c,
      [{ kind: 'skip', from: 'order_date' }],
      'target-ds',
    );
    expect(result.compareConfig).toBeNull();
  });
});
