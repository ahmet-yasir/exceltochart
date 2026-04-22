import { describe, it, expect } from 'vitest';
import {
  draftFromFilter,
  draftsEqual,
  initialDrafts,
  isEmptyDraft,
  type SlotDraft,
} from '@/store/pinned-filters-store';
import type { FilterExpression } from '@/types/query';

describe('isEmptyDraft', () => {
  it('treats null as empty', () => {
    expect(isEmptyDraft(null)).toBe(true);
  });

  it('treats empty arrays as empty for in/not_in', () => {
    expect(isEmptyDraft({ operator: 'in', value: [] })).toBe(true);
    expect(isEmptyDraft({ operator: 'not_in', value: [] })).toBe(true);
  });

  it('treats non-empty arrays as non-empty for in/not_in', () => {
    expect(isEmptyDraft({ operator: 'in', value: ['a'] })).toBe(false);
  });

  it('treats between ranges as empty unless BOTH bounds are filled', () => {
    // NumericSlot lets the user type either bound freely. Emitting a
    // partial between draft would produce `BETWEEN '' AND x` in SQL,
    // so we treat any side-blank as empty. DateSlot sidesteps this by
    // converting single-sided input to gte/lte (D-017).
    expect(isEmptyDraft({ operator: 'between', value: ['', '2026'] })).toBe(true);
    expect(isEmptyDraft({ operator: 'between', value: ['2026', ''] })).toBe(true);
    expect(isEmptyDraft({ operator: 'between', value: ['', ''] })).toBe(true);
    expect(isEmptyDraft({ operator: 'between', value: ['a', 'b'] })).toBe(false);
  });

  it('treats is_null / is_not_null as non-empty regardless of value', () => {
    expect(isEmptyDraft({ operator: 'is_null', value: null })).toBe(false);
    expect(isEmptyDraft({ operator: 'is_not_null', value: null })).toBe(false);
  });

  it('treats empty scalar value as empty', () => {
    expect(isEmptyDraft({ operator: 'eq', value: '' })).toBe(true);
    expect(isEmptyDraft({ operator: 'gt', value: null })).toBe(true);
    expect(isEmptyDraft({ operator: 'eq', value: 5 })).toBe(false);
  });
});

describe('draftsEqual', () => {
  it('treats both-empty as equal', () => {
    expect(draftsEqual(null, null)).toBe(true);
    expect(draftsEqual(null, { operator: 'in', value: [] })).toBe(true);
  });

  it('returns false when operators differ', () => {
    expect(
      draftsEqual({ operator: 'eq', value: 1 }, { operator: 'neq', value: 1 }),
    ).toBe(false);
  });

  it('compares array values deeply', () => {
    const a: SlotDraft = { operator: 'in', value: ['x', 'y'] };
    const b: SlotDraft = { operator: 'in', value: ['x', 'y'] };
    const c: SlotDraft = { operator: 'in', value: ['x', 'z'] };
    expect(draftsEqual(a, b)).toBe(true);
    expect(draftsEqual(a, c)).toBe(false);
  });
});

describe('draftFromFilter / initialDrafts', () => {
  const filters: FilterExpression[] = [
    { column: 'city', operator: 'in', value: ['Ankara'], source: 'manual' },
    { column: 'price', operator: 'gt', value: 100, source: 'manual' },
    { column: 'city', operator: 'eq', value: 'Istanbul', source: 'drilldown' },
  ];

  it('extracts the manual filter for a column', () => {
    const draft = draftFromFilter(filters, 'city');
    expect(draft).toEqual({ operator: 'in', value: ['Ankara'] });
  });

  it('ignores drill-down filters', () => {
    const out = initialDrafts(filters, ['city', 'price', 'unknown']);
    expect(out.city).toEqual({ operator: 'in', value: ['Ankara'] });
    expect(out.price).toEqual({ operator: 'gt', value: 100 });
    expect(out.unknown).toBeNull();
  });

  it('returns null for columns with no manual filter', () => {
    expect(draftFromFilter([], 'anything')).toBeNull();
  });
});
