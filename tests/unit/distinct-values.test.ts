import { describe, it, expect } from 'vitest';
import { buildDistinctValuesSql } from '@/engine/distinct-values';

describe('buildDistinctValuesSql', () => {
  it('casts the column to VARCHAR and orders by descending count', () => {
    const sql = buildDistinctValuesSql({ source: 'sales_v', column: 'city', limit: 200 });
    expect(sql).toContain('CAST("city" AS VARCHAR)');
    expect(sql).toContain('FROM "sales_v"');
    expect(sql).toContain('ORDER BY c DESC, v ASC');
  });

  it('fetches limit + 1 rows to let the caller detect "hasMore"', () => {
    const sql = buildDistinctValuesSql({ source: 't', column: 'c', limit: 200 });
    expect(sql).toContain('LIMIT 201');
  });

  it('always filters out NULL values', () => {
    const sql = buildDistinctValuesSql({ source: 't', column: 'c', limit: 10 });
    expect(sql).toContain('v IS NOT NULL');
  });

  it('adds an ILIKE clause when search is provided', () => {
    const sql = buildDistinctValuesSql({
      source: 't',
      column: 'city',
      search: 'ist',
      limit: 10,
    });
    expect(sql).toContain("v ILIKE '%ist%'");
  });

  it('omits the ILIKE clause when search is empty', () => {
    const sql = buildDistinctValuesSql({
      source: 't',
      column: 'city',
      search: '',
      limit: 10,
    });
    expect(sql).not.toContain('ILIKE');
  });

  it('escapes single quotes in the search term', () => {
    const sql = buildDistinctValuesSql({
      source: 't',
      column: 'c',
      search: "O'Brien",
      limit: 10,
    });
    expect(sql).toContain("v ILIKE '%O''Brien%'");
  });

  it('escapes embedded quotes in identifiers', () => {
    const sql = buildDistinctValuesSql({
      source: 'weird"table',
      column: 'weird"col',
      limit: 5,
    });
    expect(sql).toContain('"weird""table"');
    expect(sql).toContain('"weird""col"');
  });

  it('clamps non-positive limits to 1', () => {
    const sql = buildDistinctValuesSql({ source: 't', column: 'c', limit: 0 });
    expect(sql).toContain('LIMIT 2'); // 1 + 1 (for hasMore detection)
  });
});
