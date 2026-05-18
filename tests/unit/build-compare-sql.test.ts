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

  it('does not emit a LIMIT clause for aggregate queries', () => {
    const sql = buildCompareSql({
      spec: makeSpec({ limit: 10 }),
      config: makeConfig(),
    });
    expect(sql).not.toMatch(/\bLIMIT\b/);
  });

  describe('period-relative date alignment (groupBy = date column)', () => {
    it('projects a CASE-shifted date column when groupBy equals the compare date column', () => {
      const sql = buildCompareSql({
        spec: makeSpec({ groupBy: ['order_date'] }),
        config: makeConfig(),
      });
      // Period A rows pass through unchanged; period B rows shift by
      // (A.start - B.start) days so they land on A's calendar.
      expect(sql).toContain(
        `WHEN "order_date" >= DATE '2025-03-01' AND "order_date" < DATE '2025-04-01' THEN "order_date"`,
      );
      expect(sql).toContain(
        `"order_date" + 365`,
      );
      // Wrapped in CAST(... AS DATE) so the Arrow encoding stays pinned to
      // DATE through the CASE — without it the JS side observed a numeric
      // epoch and pivot rendered raw "1656896000…" labels.
      expect(sql).toContain('CAST(CASE');
      expect(sql).toContain('END AS DATE)');
      // The shifted expression is aliased back to the original column name
      // so the widget pivot's `row[groupByColumn]` extraction still works.
      expect(sql).toMatch(/AS DATE\) AS "order_date"/);
    });

    it('keeps non-date groupBy columns untouched while still shifting the date column', () => {
      const sql = buildCompareSql({
        spec: makeSpec({ groupBy: ['region', 'order_date'] }),
        config: makeConfig(),
      });
      // region projects raw, date projects shifted CASE.
      expect(sql).toMatch(/SELECT [^F]*?"region"/);
      expect(sql).toContain(
        `"order_date" + 365`,
      );
    });

    it('wraps the shifted CASE in DATE_TRUNC when a bucket is set on the date column', () => {
      const sql = buildCompareSql({
        spec: makeSpec({
          groupBy: ['order_date'],
          groupByBuckets: { order_date: 'month' },
        }),
        config: makeConfig({
          granularity: 'yearly',
          periodA: { year: 2025 },
          periodB: { year: 2024 },
        }),
      });
      // CAST wraps the inner CASE so DATE_TRUNC sees a DATE-typed input.
      expect(sql).toContain(`DATE_TRUNC('month', CAST(CASE`);
      // 2025-01-01 to 2024-01-01 spans 366 days (2024 is a leap year).
      expect(sql).toContain(`"order_date" + 366`);
    });

    it('emits the same shifted expression for the GROUP BY clause', () => {
      const sql = buildCompareSql({
        spec: makeSpec({ groupBy: ['order_date'] }),
        config: makeConfig(),
      });
      // Both SELECT and GROUP BY have to use the same CASE so the aggregate
      // collapses on the shifted date.
      const shiftSnippet = `"order_date" + 365`;
      const occurrences = sql.split(shiftSnippet).length - 1;
      expect(occurrences).toBeGreaterThanOrEqual(2);
    });

    it('falls back to a value-transform on the date column when present', () => {
      // valueGrouping transforms are user-authored and explicitly opt out
      // of bucketing / shifting — they win over period-relative alignment.
      const sql = buildCompareSql({
        spec: makeSpec({
          groupBy: ['order_date'],
          transforms: {
            order_date: {
              kind: 'map',
              column: 'order_date',
              mapping: { '2024-01-01': 'Q1' },
              fallback: 'other',
              otherLabel: 'Diğer',
            },
          },
        }),
        config: makeConfig(),
      });
      // The CASE-shift expression should NOT appear when the transform owns it.
      expect(sql).not.toContain(
        `"order_date" + 365`,
      );
    });

    it('leaves SELECT untouched when the date column is not in groupBy', () => {
      const sql = buildCompareSql({
        spec: makeSpec({ groupBy: ['region'] }),
        config: makeConfig(),
      });
      // No shift expression should appear — only the period CASE for __period__.
      expect(sql).not.toContain(
        `"order_date" + 365`,
      );
    });
  });

  describe('preview shape (no metrics + no groupBy)', () => {
    it('emits SELECT *, ... AS __period__ instead of an aggregate', () => {
      const sql = buildCompareSql({
        spec: makeSpec({ groupBy: [], metrics: [], limit: 500 }),
        config: makeConfig(),
      });
      expect(sql).toContain('SELECT *,');
      expect(sql).toContain('AS __period__');
      expect(sql).not.toMatch(/\bGROUP BY\b/);
      expect(sql).not.toMatch(/\bSUM\(/);
    });

    it('honours the spec limit on preview', () => {
      const sql = buildCompareSql({
        spec: makeSpec({ groupBy: [], metrics: [], limit: 500 }),
        config: makeConfig(),
      });
      expect(sql).toMatch(/\bLIMIT 500\b/);
    });

    it('keeps the period membership predicate in WHERE', () => {
      const sql = buildCompareSql({
        spec: makeSpec({ groupBy: [], metrics: [] }),
        config: makeConfig(),
      });
      expect(sql).toContain(`"order_date" >= DATE '2025-03-01'`);
      expect(sql).toContain(`"order_date" >= DATE '2024-03-01'`);
    });

    it('orders by __period__ then date so rows group visually by period', () => {
      const sql = buildCompareSql({
        spec: makeSpec({ groupBy: [], metrics: [] }),
        config: makeConfig(),
      });
      expect(sql).toContain('ORDER BY __period__, "order_date"');
    });

    it('still applies user filters that target other columns', () => {
      const sql = buildCompareSql({
        spec: makeSpec({
          groupBy: [],
          metrics: [],
          filters: [{ column: 'region', operator: 'eq', value: 'EU' }],
        }),
        config: makeConfig(),
      });
      expect(sql).toContain(`"region" = 'EU'`);
    });
  });
});
