import { describe, it, expect } from 'vitest';
import { buildOverrideExpr } from '@/engine/column-overrides';

describe('buildOverrideExpr', () => {
  it('text override preserves canonical trimmed value', () => {
    const sql = buildOverrideExpr('city', { type: 'text' });
    expect(sql).toBe(`NULLIF(TRIM("city"), '') AS "city"`);
  });

  it('standard numeric override uses TRY_CAST to DOUBLE', () => {
    const sql = buildOverrideExpr('price', { type: 'numeric' });
    expect(sql).toBe(
      `TRY_CAST(NULLIF(TRIM("price"), '') AS DOUBLE) AS "price"`,
    );
  });

  it('TR numeric override strips thousand dots and rewrites decimal comma', () => {
    const sql = buildOverrideExpr('price', {
      type: 'numeric',
      trNumeric: true,
    });
    expect(sql).toContain(`REPLACE(REPLACE(NULLIF(TRIM("price"), ''), '.', ''), ',', '.')`);
    expect(sql).toContain('AS DOUBLE');
    expect(sql.endsWith('AS "price"')).toBe(true);
  });

  it('ISO date uses TRY_CAST AS DATE', () => {
    const sql = buildOverrideExpr('d', { type: 'date', dateFormat: 'iso' });
    expect(sql).toContain(`TRY_CAST(NULLIF(TRIM("d"), '') AS DATE)`);
    expect(sql.startsWith('CAST(')).toBe(true);
    expect(sql.endsWith('AS DATE) AS "d"')).toBe(true);
  });

  it.each([
    ['tr_dot', '%d.%m.%Y'],
    ['tr_slash', '%d/%m/%Y'],
    ['tr_dash', '%d-%m-%Y'],
  ] as const)('date format %s uses try_strptime with %s', (fmt, pattern) => {
    const sql = buildOverrideExpr('d', { type: 'date', dateFormat: fmt });
    expect(sql).toContain(`try_strptime(NULLIF(TRIM("d"), ''), '${pattern}')`);
  });

  it('escapes embedded quotes in column names', () => {
    const sql = buildOverrideExpr('weird"col', { type: 'text' });
    expect(sql).toContain('"weird""col"');
  });
});
