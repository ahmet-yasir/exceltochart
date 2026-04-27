import { describe, it, expect } from 'vitest';
import { buildTransformExpr } from '@/engine/value-transforms';

describe('buildTransformExpr — map', () => {
  it('emits a CASE with WHEN per entry and CAST as ELSE when fallback is as_is', () => {
    const sql = buildTransformExpr({
      kind: 'map',
      column: 'city',
      mapping: { ist: 'Istanbul', istanbul: 'Istanbul', izm: 'Izmir' },
      fallback: 'as_is',
    });
    // The LHS of every WHEN is the Turkish-aware case-folded column expression,
    // and the source key is lowercased the same way before quoting.
    expect(sql).toContain(`= 'ist' THEN 'Istanbul'`);
    expect(sql).toContain(`= 'istanbul' THEN 'Istanbul'`);
    expect(sql).toContain(`= 'izm' THEN 'Izmir'`);
    expect(sql).toContain(`ELSE CAST("city" AS VARCHAR) END`);
    expect(sql.startsWith('CASE ')).toBe(true);
  });

  it('uses the "other" fallback label when requested', () => {
    const sql = buildTransformExpr({
      kind: 'map',
      column: 'city',
      mapping: { ist: 'Istanbul' },
      fallback: 'other',
      otherLabel: 'Other',
    });
    expect(sql).toContain(`ELSE 'Other' END`);
    // No CAST in the ELSE branch (it's a literal); the WHEN comparator
    // legitimately wraps the column in CAST AS VARCHAR for case folding.
    expect(sql).not.toContain(`ELSE CAST`);
  });

  it('defaults the other label to "Diğer"', () => {
    const sql = buildTransformExpr({
      kind: 'map',
      column: 'city',
      mapping: { ist: 'Istanbul' },
      fallback: 'other',
    });
    expect(sql).toContain(`ELSE 'Diğer' END`);
  });

  it('escapes quotes in source/destination/column identifier', () => {
    const sql = buildTransformExpr({
      kind: 'map',
      column: 'weird"col',
      mapping: { "O'Brien": "O'Brien Inc" },
      fallback: 'as_is',
    });
    expect(sql).toContain(`"weird""col"`);
    // The source key is case-folded (lowercased) before quoting so the
    // WHEN comparison is locale-insensitive — single quotes still doubled.
    expect(sql).toContain(`'o''brien'`);
    // Destination label is preserved verbatim apart from quote-escaping.
    expect(sql).toContain(`'O''Brien Inc'`);
  });

  it('collapses to a plain CAST when mapping is empty (fallback as_is)', () => {
    const sql = buildTransformExpr({
      kind: 'map',
      column: 'city',
      mapping: {},
      fallback: 'as_is',
    });
    expect(sql).toBe(`CAST("city" AS VARCHAR)`);
  });

  it('collapses to the constant other label when mapping is empty (fallback other)', () => {
    const sql = buildTransformExpr({
      kind: 'map',
      column: 'city',
      mapping: {},
      fallback: 'other',
      otherLabel: 'X',
    });
    expect(sql).toBe(`'X'`);
  });
});

describe('buildTransformExpr — bin', () => {
  it('emits a CASE with half-open [min, max) ranges and an ELSE other label', () => {
    const sql = buildTransformExpr({
      kind: 'bin',
      column: 'age',
      bins: [
        { max: 18, label: 'Under 18' },
        { min: 18, max: 65, label: 'Adult' },
        { min: 65, label: '65+' },
      ],
    });
    expect(sql).toContain(`WHEN "age" < 18 THEN 'Under 18'`);
    expect(sql).toContain(`WHEN "age" >= 18 AND "age" < 65 THEN 'Adult'`);
    expect(sql).toContain(`WHEN "age" >= 65 THEN '65+'`);
    expect(sql).toContain(`ELSE 'Diğer' END`);
  });

  it('uses a custom other label when provided', () => {
    const sql = buildTransformExpr({
      kind: 'bin',
      column: 'revenue',
      bins: [{ min: 0, max: 1000, label: 'Low' }],
      otherLabel: 'N/A',
    });
    expect(sql).toContain(`ELSE 'N/A' END`);
  });

  it('falls back to a plain CAST when no bins are defined', () => {
    const sql = buildTransformExpr({
      kind: 'bin',
      column: 'age',
      bins: [],
    });
    expect(sql).toBe(`CAST("age" AS VARCHAR)`);
  });

  it('treats a bin with no min and no max as an always-true catchall', () => {
    const sql = buildTransformExpr({
      kind: 'bin',
      column: 'age',
      bins: [{ label: 'Everything' }],
    });
    expect(sql).toContain(`WHEN TRUE THEN 'Everything'`);
  });
});
