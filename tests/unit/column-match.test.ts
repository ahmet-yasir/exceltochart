import { describe, expect, it } from 'vitest';
import type { ColumnMeta } from '@/types/dataset';
import {
  bestMatch,
  levenshtein,
  MIN_SCORE,
  normalize,
  rankCandidates,
  similarity,
} from '@/features/save-load/column-match';

const v = (name: string, sqlType: string = 'VARCHAR'): ColumnMeta => ({
  name,
  sqlType,
});

describe('normalize', () => {
  it('folds Turkish diacritics and casing', () => {
    expect(normalize('Müşteri Adı')).toBe('musteri adi');
    expect(normalize('İL')).toBe('il');
    expect(normalize('ÇALIŞAN')).toBe('calisan');
  });

  it('collapses separators to single spaces', () => {
    expect(normalize('customer_name')).toBe('customer name');
    expect(normalize('customer-name')).toBe('customer name');
    expect(normalize('customer   name')).toBe('customer name');
    expect(normalize('  customer___name  ')).toBe('customer name');
  });

  it('leaves already-normalized strings unchanged', () => {
    expect(normalize('revenue')).toBe('revenue');
  });
});

describe('levenshtein', () => {
  it('returns 0 for equal strings', () => {
    expect(levenshtein('abc', 'abc')).toBe(0);
  });

  it('counts edits symmetrically', () => {
    expect(levenshtein('kitten', 'sitting')).toBe(3);
    expect(levenshtein('sitting', 'kitten')).toBe(3);
  });

  it('handles empty inputs', () => {
    expect(levenshtein('', 'abc')).toBe(3);
    expect(levenshtein('abc', '')).toBe(3);
    expect(levenshtein('', '')).toBe(0);
  });
});

describe('similarity', () => {
  it('scores 1 for normalized-equal names regardless of case/diacritics', () => {
    expect(similarity(v('Müşteri Adı'), v('musteri_adi'))).toBeCloseTo(1, 5);
  });

  it('gives a type-agreement bonus', () => {
    const sameType = similarity(v('price', 'DOUBLE'), v('prices', 'DOUBLE'));
    const diffType = similarity(v('price', 'DOUBLE'), v('prices', 'VARCHAR'));
    expect(sameType).toBeGreaterThan(diffType);
  });

  it('caps the score at 1', () => {
    expect(similarity(v('x', 'DOUBLE'), v('x', 'DOUBLE'))).toBeLessThanOrEqual(1);
  });

  it('is low for unrelated names', () => {
    expect(similarity(v('revenue'), v('customer_id'))).toBeLessThan(MIN_SCORE);
  });
});

describe('rankCandidates', () => {
  it('orders by score descending and drops below-floor candidates', () => {
    const source = v('revenue', 'DOUBLE');
    const ranked = rankCandidates(source, [
      v('id', 'BIGINT'),
      v('Revenue', 'DOUBLE'),
      v('reveneu', 'DOUBLE'),
      v('customer_name'),
    ]);
    expect(ranked.map((r) => r.column.name)).toEqual(['Revenue', 'reveneu']);
    expect(ranked[0]!.score).toBeGreaterThan(ranked[1]!.score);
  });

  it('preserves input order on score ties', () => {
    const source = v('name');
    const ranked = rankCandidates(source, [v('nome'), v('naem')]);
    expect(ranked[0]!.column.name).toBe('nome');
    expect(ranked[1]!.column.name).toBe('naem');
  });
});

describe('bestMatch', () => {
  it('prefers exact-name match even when sqlType drifted', () => {
    const picked = bestMatch(v('revenue', 'DOUBLE'), [
      v('revenu', 'DOUBLE'),
      v('revenue', 'VARCHAR'),
    ]);
    expect(picked?.name).toBe('revenue');
  });

  it('falls back to best fuzzy match when no exact match exists', () => {
    const picked = bestMatch(v('Müşteri Adı'), [
      v('customer_id'),
      v('musteri_adi'),
    ]);
    expect(picked?.name).toBe('musteri_adi');
  });

  it('returns null when nothing clears the floor', () => {
    const picked = bestMatch(v('revenue'), [v('xxxyyy'), v('aaabbb')]);
    expect(picked).toBeNull();
  });
});
