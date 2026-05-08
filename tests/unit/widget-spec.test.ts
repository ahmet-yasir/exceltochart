import { describe, it, expect } from 'vitest';
import {
  buildSpec,
  aggregationsForColumn,
  isNumericSqlType,
  WIDGET_METRIC_ALIAS,
  DEFAULT_CHART_LIMIT,
} from '@/engine/widget-spec';
import type { WidgetConfig } from '@/types/widget';
import type { FilterExpression } from '@/types/query';

const datasetId = 'ds1';
const filters: FilterExpression[] = [
  { column: 'city', operator: 'eq', value: 'Istanbul' },
];

describe('buildSpec', () => {
  it('produces a KPI spec with no groupBy and no limit', () => {
    const widget: WidgetConfig = {
      id: 'w1',
      datasetId,
      mode: 'normal',
      kind: 'kpi',
      title: 'Total revenue',
      metric: { column: 'revenue', aggregation: 'sum' },
    };

    const spec = buildSpec(widget, filters);

    expect(spec.source).toBe(datasetId);
    expect(spec.filters).toBe(filters);
    expect(spec.groupBy).toEqual([]);
    expect(spec.metrics).toEqual([
      { column: 'revenue', aggregation: 'sum', alias: WIDGET_METRIC_ALIAS },
    ]);
    expect(spec.limit).toBeUndefined();
    expect(spec.sort).toBeUndefined();
  });

  it('produces a bar chart spec with groupBy, sort, and default limit', () => {
    const widget: WidgetConfig = {
      id: 'w2',
      datasetId,
      mode: 'normal',
      kind: 'bar',
      title: 'Revenue by city',
      groupBy: 'city',
      metric: { column: 'revenue', aggregation: 'sum' },
    };

    const spec = buildSpec(widget, []);

    expect(spec.groupBy).toEqual(['city']);
    expect(spec.limit).toBe(DEFAULT_CHART_LIMIT);
    expect(spec.sort).toEqual([
      { column: WIDGET_METRIC_ALIAS, direction: 'desc' },
    ]);
  });

  it('honours an explicit limit on chart widgets', () => {
    const widget: WidgetConfig = {
      id: 'w3',
      datasetId,
      mode: 'normal',
      kind: 'line',
      title: 'Top 25',
      groupBy: 'city',
      metric: { column: 'revenue', aggregation: 'avg' },
      limit: 25,
    };

    expect(buildSpec(widget, []).limit).toBe(25);
  });

  it('omits groupBy when a chart widget has none set', () => {
    const widget: WidgetConfig = {
      id: 'w4',
      datasetId,
      mode: 'normal',
      kind: 'pie',
      title: 'Missing group',
      metric: { column: 'revenue', aggregation: 'sum' },
    };

    expect(buildSpec(widget, []).groupBy).toEqual([]);
  });
});

describe('isNumericSqlType', () => {
  it.each([
    ['DOUBLE', true],
    ['BIGINT', true],
    ['DECIMAL(18, 2)', true],
    ['HUGEINT', true],
    ['VARCHAR', false],
    ['DATE', false],
    ['TIMESTAMP', false],
    ['BOOLEAN', false],
  ])('%s → %s', (t, expected) => {
    expect(isNumericSqlType(t)).toBe(expected);
  });
});

describe('aggregationsForColumn', () => {
  it('returns the full numeric set for a numeric column', () => {
    const aggs = aggregationsForColumn({ name: 'x', sqlType: 'DOUBLE' });
    expect(aggs).toContain('sum');
    expect(aggs).toContain('avg');
    expect(aggs).toContain('median');
  });

  it('restricts to count / count_distinct for non-numeric', () => {
    const aggs = aggregationsForColumn({ name: 'city', sqlType: 'VARCHAR' });
    expect(aggs).toEqual(['count', 'count_distinct']);
  });

  it('treats missing column as non-numeric', () => {
    expect(aggregationsForColumn(undefined)).toEqual(['count', 'count_distinct']);
  });
});
