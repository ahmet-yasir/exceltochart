import { describe, it, expect } from 'vitest';
import { buildCompareSql } from '@/engine/build-compare-sql';
import type { QuerySpec } from '@/types/query';
import type { CompareConfigEntry } from '@/persistence/config-db';

function makeSpec(over: Partial<QuerySpec> = {}): QuerySpec {
  return {
    source: 'sales',
    filters: [],
    groupBy: ['region'],
    metrics: [{ column: 'amount', aggregation: 'sum', alias: 'metric' }],
    ...over,
  };
}

function makeConfig(over: Partial<CompareConfigEntry> = {}): CompareConfigEntry {
  return {
    datasetId: 'sales',
    dateColumn: 'order_date',
    granularity: 'monthly',
    periodA: { year: 2025, sub: 3 },
    periodB: { year: 2024, sub: 3 },
    updatedAt: 0,
    ...over,
  };
}

describe('buildCompareSql', () => {
  it('emits the period CASE projecting __period__', () => {
    const sql = buildCompareSql({ spec: makeSpec(), config: makeConfig() });
    expect(sql).toContain(`CASE`);
    expect(sql).toContain(`THEN 'A'`);
    expect(sql).toContain(`THEN 'B'`);
    expect(sql).toContain(`AS __period__`);
  });

  it('uses the configured date column in both period predicates', () => {
    const sql = buildCompareSql({ spec: makeSpec(), config: makeConfig() });
    expect(sql).toContain(`"order_date" >= DATE '2025-03-01'`);
    expect(sql).toContain(`"order_date" < DATE '2025-04-01'`);
    expect(sql).toContain(`"order_date" >= DATE '2024-03-01'`);
    expect(sql).toContain(`"order_date" < DATE '2024-04-01'`);
  });

  it('groups by __period__ and the spec groupBy columns', () => {
    const sql = buildCompareSql({ spec: makeSpec(), config: makeConfig() });
    expect(sql).toContain('GROUP BY __period__, "region"');
  });

  it('preserves metric aggregation aliases', () => {
    const sql = buildCompareSql({ spec: makeSpec(), config: makeConfig() });
    expect(sql).toContain(`SUM("amount") AS "metric"`);
  });

  it('emits both predicates inside an OR in WHERE', () => {
    const sql = buildCompareSql({ spec: makeSpec(), config: makeConfig() });
    expect(sql).toContain('WHERE');
    expect(sql).toMatch(/\(\("order_date" >= DATE '2025-03-01'.*OR .*'2024-03-01'/);
  });

  it('drops user filters that target the comparison date column', () => {
    const sql = buildCompareSql({
      spec: makeSpec({
        filters: [{ column: 'order_date', operator: 'eq', value: '2024-01-01' }],
      }),
      config: makeConfig(),
    });
    // The period windows replace the date filter; raw 'eq' shouldn't appear.
    expect(sql).not.toContain(`= '2024-01-01'`);
  });

  it('keeps user filters that target other columns', () => {
    const sql = buildCompareSql({
      spec: makeSpec({
        filters: [{ column: 'region', operator: 'eq', value: 'EU' }],
      }),
      config: makeConfig(),
    });
    expect(sql).toContain(`"region" = 'EU'`);
  });

  it('handles yearly granularity (no sub)', () => {
    const sql = buildCompareSql({
      spec: makeSpec(),
      config: makeConfig({
        granularity: 'yearly',
        periodA: { year: 2025 },
        periodB: { year: 2024 },
      }),
    });
    expect(sql).toContain(`"order_date" >= DATE '2025-01-01'`);
    expect(sql).toContain(`"order_date" < DATE '2026-01-01'`);
    expect(sql).toContain(`"order_date" >= DATE '2024-01-01'`);
    expect(sql).toContain(`"order_date" < DATE '2025-01-01'`);
  });

  it('orders by groupBy columns then __period__ when no sort is set', () => {
    const sql = buildCompareSql({ spec: makeSpec(), config: makeConfig() });
    expect(sql).toContain('ORDER BY "region", __period__');
  });

  it('honours an explicit sort by appending __period__ as a tiebreaker', () => {
    const sql = buildCompareSql({
      spec: makeSpec({ sort: [{ column: 'metric', direction: 'desc' }] }),
      config: makeConfig(),
    });
    expect(sql).toContain('ORDER BY "metric" DESC, __period__');
  });

  it('does not emit a LIMIT clause', () => {
    const sql = buildCompareSql({
      spec: makeSpec({ limit: 10 }),
      config: makeConfig(),
    });
    expect(sql).not.toMatch(/\bLIMIT\b/);
  });
});
