import { describe, it, expect } from 'vitest';
import {
  inferSemanticHint,
  buildProfileAggregateSql,
  buildSampleValuesSql,
} from '@/engine/profiler';
import type { ColumnMeta } from '@/types/dataset';

describe('inferSemanticHint', () => {
  it('returns "date" for DATE / TIMESTAMP sql types regardless of sample', () => {
    expect(inferSemanticHint('DATE', 'order_date', [])).toBe('date');
    expect(inferSemanticHint('TIMESTAMP', 'created_at', [])).toBe('date');
    expect(inferSemanticHint('DATE', 'anything', ['not', 'a', 'date'])).toBe(
      'date',
    );
  });

  it('returns "id" for id-shaped column names', () => {
    expect(inferSemanticHint('VARCHAR', 'id', [])).toBe('id');
    expect(inferSemanticHint('VARCHAR', 'customer_id', [])).toBe('id');
    expect(inferSemanticHint('VARCHAR', 'session_uuid', [])).toBe('id');
  });

  it('returns "email" when ≥90% of values match the email pattern', () => {
    const emails = [
      'a@example.com',
      'b@example.com',
      'c@example.com',
      'd@example.com',
      'e@example.com',
      'f@example.com',
      'g@example.com',
      'h@example.com',
      'i@example.com',
      'bad-but-10-percent',
    ];
    expect(inferSemanticHint('VARCHAR', 'contact', emails)).toBe('email');
  });

  it('returns "currency" for symbol-prefixed monetary values', () => {
    const values = ['$12.00', '$3.50', '$99', '$1,200.00', '$7'];
    expect(inferSemanticHint('VARCHAR', 'amount', values)).toBe('currency');
  });

  it('returns "country" for ISO-2 codes in the known list', () => {
    const values = ['TR', 'US', 'DE', 'FR', 'GB'];
    expect(inferSemanticHint('VARCHAR', 'market', values)).toBe('country');
  });

  it('does not misclassify random 2-letter uppercase strings as country', () => {
    const values = ['XX', 'YY', 'ZZ', 'QQ', 'WW'];
    expect(inferSemanticHint('VARCHAR', 'code', values)).toBeUndefined();
  });

  it('returns undefined when the sample is empty and name gives no hint', () => {
    expect(inferSemanticHint('VARCHAR', 'notes', [])).toBeUndefined();
    expect(inferSemanticHint('VARCHAR', 'notes', ['', '', ''])).toBeUndefined();
  });
});

describe('buildProfileAggregateSql', () => {
  const cols: ColumnMeta[] = [
    { name: 'city', sqlType: 'VARCHAR' },
    { name: 'price', sqlType: 'DOUBLE' },
  ];

  it('wraps the source in a sampled CTE', () => {
    const { sql } = buildProfileAggregateSql('sales_v', cols, 10_000);
    expect(sql).toContain('FROM "sales_v" USING SAMPLE 10000 ROWS');
    expect(sql).toContain('SELECT COUNT(*) AS __n');
  });

  it('emits a null-count and distinct-count per column with matching keys', () => {
    const { sql, keys } = buildProfileAggregateSql('sales_v', cols, 1_000);
    expect(keys).toHaveLength(2);
    for (const k of keys) {
      expect(sql).toContain(`AS "${k.nulls}"`);
      expect(sql).toContain(`AS "${k.distinct}"`);
    }
  });

  it('escapes identifiers containing quotes', () => {
    const dangerous: ColumnMeta[] = [{ name: 'weird"name', sqlType: 'VARCHAR' }];
    const { sql } = buildProfileAggregateSql('t', dangerous, 100);
    expect(sql).toContain('"weird""name"');
  });

  it('floors non-integer sample sizes', () => {
    const { sql } = buildProfileAggregateSql('t', cols, 99.9);
    expect(sql).toContain('USING SAMPLE 99 ROWS');
  });
});

describe('buildSampleValuesSql', () => {
  it('casts the column to VARCHAR, groups by value, and limits to topN', () => {
    const sql = buildSampleValuesSql('sales_v', 'city', 10_000, 20);
    expect(sql).toContain('CAST("city" AS VARCHAR)');
    expect(sql).toContain('FROM "sales_v" USING SAMPLE 10000 ROWS');
    expect(sql).toContain('ORDER BY c DESC LIMIT 20');
    expect(sql).toContain("WHERE v IS NOT NULL");
  });
});
