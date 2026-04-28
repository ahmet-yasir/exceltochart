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
  return buildConfig({
    currentColumns: [col('region'), col('revenue', 'DOUBLE'), col('year', 'BIGINT')],
    widgets: [widget()],
    pinnedFilters: ['region'],
    columnOverrides: { year: { type: 'text' } },
    valueGroupings: {
      region: {
        kind: 'map',
        column: 'region',
        mapping: { ist: 'Istanbul' },
        fallback: 'as_is',
      },
    },
    layouts: {
      kpi: [],
      chart: [{ i: 'w1', x: 0, y: 0, w: 4, h: 3 }],
    },
    ...over,
  });
}

describe('buildConfig / serializeConfig', () => {
  it('produces a versioned DTO with cloned arrays', () => {
    const c = baseConfig();
    expect(c.version).toBe(CONFIG_VERSION);
    expect(c.widgets).toHaveLength(1);
    expect(c.widgets[0]!.datasetId).toBe('__EXPORTED__');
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

  it('rejects missing required fields', () => {
    const c = baseConfig();
    const { widgets: _, ...rest } = c;
    void _;
    expect(() => parseConfig(JSON.stringify(rest))).toThrow(/eksik alan/);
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
});

describe('applyImport', () => {
  it('remaps widget columns and assigns the target datasetId', () => {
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
    expect(result.widgets).toHaveLength(1);
    const w = result.widgets[0]!;
    expect(w.datasetId).toBe('target-ds');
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
    expect(result.widgets).toHaveLength(0);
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
    expect(result.pinnedFilters).toEqual(['Region']);
    expect(Object.keys(result.columnOverrides)).toEqual(['yr']);
    expect(Object.keys(result.valueGroupings)).toEqual(['Region']);
    const transform = result.valueGroupings.Region!;
    expect(transform.column).toBe('Region');
  });

  it('filters layout items down to surviving widgets', () => {
    const c = baseConfig({
      layouts: {
        kpi: [],
        chart: [
          { i: 'w1', x: 0, y: 0, w: 4, h: 3 },
          { i: 'orphan', x: 4, y: 0, w: 4, h: 3 },
        ],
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
    expect(result.layouts.chart.map((i) => i.i)).toEqual(['w1']);
  });
});
