import { describe, it, expect } from 'vitest';
import { buildSql, formatSqlForDisplay } from '@/engine/build-sql';
import type { QuerySpec } from '@/types/query';

function specWith(over: Partial<QuerySpec> = {}): QuerySpec {
  return {
    source: 'sales',
    filters: [],
    groupBy: [],
    metrics: [],
    ...over,
  };
}

describe('buildSql', () => {
  it('returns SELECT * when no groupBy and no metrics', () => {
    expect(buildSql(specWith())).toBe('SELECT * FROM "sales"');
  });

  it('renders SUM with alias and FROM clause', () => {
    const sql = buildSql(
      specWith({
        metrics: [{ column: 'amount', aggregation: 'sum', alias: 'total' }],
      }),
    );
    expect(sql).toBe('SELECT SUM("amount") AS "total" FROM "sales"');
  });

  it('renders COUNT_DISTINCT with the right keyword', () => {
    const sql = buildSql(
      specWith({
        metrics: [
          { column: 'customer', aggregation: 'count_distinct', alias: 'unique' },
        ],
      }),
    );
    expect(sql).toContain('COUNT(DISTINCT "customer") AS "unique"');
  });

  it('emits GROUP BY when groupBy is set', () => {
    const sql = buildSql(
      specWith({
        groupBy: ['region'],
        metrics: [{ column: 'amount', aggregation: 'sum', alias: 'total' }],
      }),
    );
    expect(sql).toContain('GROUP BY "region"');
  });

  it('emits DATE_TRUNC for groupByBuckets', () => {
    const sql = buildSql(
      specWith({
        groupBy: ['order_date'],
        metrics: [{ column: 'amount', aggregation: 'sum', alias: 'total' }],
        groupByBuckets: { order_date: 'month' },
      }),
    );
    expect(sql).toContain(`DATE_TRUNC('month', "order_date") AS "order_date"`);
    expect(sql).toContain(`GROUP BY DATE_TRUNC('month', "order_date")`);
  });

  it('emits WHERE when filters are present', () => {
    const sql = buildSql(
      specWith({
        filters: [{ column: 'region', operator: 'eq', value: 'EU' }],
      }),
    );
    expect(sql).toContain(`WHERE`);
    expect(sql).toContain(`"region"`);
  });

  it('emits LIMIT when set', () => {
    expect(buildSql(specWith({ limit: 25 }))).toContain('LIMIT 25');
  });

  it('floors fractional limits', () => {
    expect(buildSql(specWith({ limit: 25.7 }))).toContain('LIMIT 25');
  });

  it('emits ORDER BY clauses in order', () => {
    const sql = buildSql(
      specWith({
        sort: [
          { column: 'region', direction: 'asc' },
          { column: 'amount', direction: 'desc' },
        ],
      }),
    );
    expect(sql).toContain('ORDER BY "region" ASC, "amount" DESC');
  });

  it('escapes identifiers with embedded quotes', () => {
    const sql = buildSql(specWith({ source: 'weird"tbl' }));
    expect(sql).toContain('"weird""tbl"');
  });
});

describe('formatSqlForDisplay', () => {
  it('breaks before each major clause', () => {
    const out = formatSqlForDisplay(
      'SELECT "a", "b" FROM "t" WHERE "a" = 1 GROUP BY "a" ORDER BY "b" LIMIT 10',
    );
    expect(out).toBe(
      'SELECT\n  "a",\n  "b"\nFROM "t"\nWHERE "a" = 1\nGROUP BY "a"\nORDER BY "b"\nLIMIT 10',
    );
  });

  it('does not break a clause-less statement', () => {
    expect(formatSqlForDisplay('SELECT * FROM "t"')).toBe(
      'SELECT\n  *\nFROM "t"',
    );
  });
});
