import { describe, it, expect } from 'vitest';
import { hashSpec } from '@/engine/spec-hash';
import type { QuerySpec } from '@/types/query';

const base: QuerySpec = {
  source: 'ds1',
  filters: [],
  groupBy: ['country'],
  metrics: [{ column: 'revenue', aggregation: 'sum', alias: 'total' }],
};

describe('hashSpec', () => {
  it('produces identical hashes for identical specs', () => {
    expect(hashSpec(base)).toBe(hashSpec({ ...base }));
  });

  it('is order-invariant for filters', () => {
    const a: QuerySpec = {
      ...base,
      filters: [
        { column: 'year', operator: 'eq', value: 2026 },
        { column: 'country', operator: 'eq', value: 'TR' },
      ],
    };
    const b: QuerySpec = {
      ...base,
      filters: [
        { column: 'country', operator: 'eq', value: 'TR' },
        { column: 'year', operator: 'eq', value: 2026 },
      ],
    };
    expect(hashSpec(a)).toBe(hashSpec(b));
  });

  it('differs when filter values differ', () => {
    const a: QuerySpec = {
      ...base,
      filters: [{ column: 'year', operator: 'eq', value: 2026 }],
    };
    const b: QuerySpec = {
      ...base,
      filters: [{ column: 'year', operator: 'eq', value: 2025 }],
    };
    expect(hashSpec(a)).not.toBe(hashSpec(b));
  });

  it('treats manual and drilldown filters as distinct', () => {
    const a: QuerySpec = {
      ...base,
      filters: [{ column: 'year', operator: 'eq', value: 2026, source: 'manual' }],
    };
    const b: QuerySpec = {
      ...base,
      filters: [{ column: 'year', operator: 'eq', value: 2026, source: 'drilldown' }],
    };
    expect(hashSpec(a)).not.toBe(hashSpec(b));
  });
});
