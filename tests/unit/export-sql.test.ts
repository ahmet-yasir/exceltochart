import { describe, it, expect } from 'vitest';
import { buildExportSql, buildExportCountSql } from '@/engine/export-sql';
import type { ColumnTransform } from '@/types/query';

describe('buildExportSql', () => {
  it('projects every column in order with no WHERE when filters are empty', () => {
    const sql = buildExportSql({
      source: 't',
      columns: ['a', 'b'],
      filters: [],
    });
    expect(sql).toBe('SELECT "a", "b" FROM "t"');
  });

  it('falls back to SELECT * when no columns are passed', () => {
    const sql = buildExportSql({
      source: 't',
      columns: [],
      filters: [],
    });
    expect(sql).toBe('SELECT * FROM "t"');
  });

  it('escapes identifiers with embedded double quotes', () => {
    const sql = buildExportSql({
      source: 'weird"tbl',
      columns: ['weird"col'],
      filters: [],
    });
    expect(sql).toContain('"weird""tbl"');
    expect(sql).toContain('"weird""col"');
  });

  it('emits a WHERE clause matching buildCondition shape', () => {
    const sql = buildExportSql({
      source: 't',
      columns: ['a'],
      filters: [
        { column: 'x', operator: 'eq', value: 'foo' },
        { column: 'y', operator: 'gte', value: 10 },
      ],
    });
    expect(sql).toContain(`WHERE "x" = 'foo' AND "y" >= 10`);
  });

  it('handles in / between / is_null operators', () => {
    const sql = buildExportSql({
      source: 't',
      columns: ['a'],
      filters: [
        { column: 'a', operator: 'in', value: ['x', 'y'] },
        { column: 'b', operator: 'between', value: [1, 5] },
        { column: 'c', operator: 'is_null', value: null },
      ],
    });
    expect(sql).toContain(`"a" IN ('x', 'y')`);
    expect(sql).toContain(`"b" BETWEEN 1 AND 5`);
    expect(sql).toContain(`"c" IS NULL`);
  });

  it('wraps transformed columns in a CASE expression with the original alias', () => {
    const cityMap: ColumnTransform = {
      kind: 'map',
      column: 'city',
      mapping: { ist: 'Istanbul' },
      fallback: 'as_is',
    };
    const sql = buildExportSql({
      source: 't',
      columns: ['city', 'sales'],
      filters: [],
      transforms: { city: cityMap },
    });
    expect(sql).toMatch(/CASE .* AS "city"/);
    // Untransformed columns stay as bare quoted identifiers.
    expect(sql).toContain(', "sales"');
  });

  it('applies the transform to filter column references too', () => {
    const cityMap: ColumnTransform = {
      kind: 'map',
      column: 'city',
      mapping: { ist: 'Istanbul' },
      fallback: 'as_is',
    };
    const sql = buildExportSql({
      source: 't',
      columns: ['city'],
      filters: [{ column: 'city', operator: 'eq', value: 'Istanbul' }],
      transforms: { city: cityMap },
    });
    // Filter LHS should be the CASE expression, not the bare identifier.
    expect(sql).toMatch(/WHERE CASE .* = 'Istanbul'/);
    // CASE appears once for the SELECT projection and once for the WHERE LHS.
    const caseCount = sql.match(/CASE/g)?.length ?? 0;
    expect(caseCount).toBeGreaterThanOrEqual(2);
  });

  it('leaves filter LHS as a bare identifier when no transform is set', () => {
    const sql = buildExportSql({
      source: 't',
      columns: ['a'],
      filters: [{ column: 'a', operator: 'eq', value: 1 }],
    });
    expect(sql).toContain(`WHERE "a" = 1`);
    expect(sql).not.toContain('CASE');
  });

  it('only transforms the columns that have an entry in the transforms map', () => {
    const sql = buildExportSql({
      source: 't',
      columns: ['city', 'product'],
      filters: [
        { column: 'city', operator: 'eq', value: 'Istanbul' },
        { column: 'product', operator: 'eq', value: 'Widget' },
      ],
      transforms: {
        city: {
          kind: 'map',
          column: 'city',
          mapping: { ist: 'Istanbul' },
          fallback: 'as_is',
        },
      },
    });
    // product has no transform → bare identifier in WHERE.
    expect(sql).toContain(`"product" = 'Widget'`);
  });
});

describe('buildExportCountSql', () => {
  it('emits COUNT(*)::BIGINT AS n with no WHERE when filters empty', () => {
    expect(buildExportCountSql({ source: 't', filters: [] })).toBe(
      'SELECT COUNT(*)::BIGINT AS n FROM "t"',
    );
  });

  it('shares its WHERE clause shape with buildExportSql', () => {
    const filters = [
      { column: 'x', operator: 'eq' as const, value: 'foo' },
      { column: 'y', operator: 'gte' as const, value: 10 },
    ];
    const cnt = buildExportCountSql({ source: 't', filters });
    const sel = buildExportSql({ source: 't', columns: ['*'], filters });
    const whereOf = (s: string): string => s.split(' WHERE ')[1] ?? '';
    expect(whereOf(cnt)).toBe(whereOf(sel));
  });

  it('uses transformed filter LHS in WHERE', () => {
    const sql = buildExportCountSql({
      source: 't',
      filters: [{ column: 'city', operator: 'eq', value: 'Istanbul' }],
      transforms: {
        city: {
          kind: 'map',
          column: 'city',
          mapping: { ist: 'Istanbul' },
          fallback: 'as_is',
        },
      },
    });
    expect(sql).toMatch(/WHERE CASE .* = 'Istanbul'/);
  });
});
