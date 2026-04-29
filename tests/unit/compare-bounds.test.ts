import { describe, it, expect } from 'vitest';
import { periodBounds } from '@/engine/compare-bounds';

describe('periodBounds', () => {
  it('yearly produces a full calendar year', () => {
    expect(periodBounds('yearly', { year: 2025 })).toEqual({
      start: '2025-01-01',
      end: '2026-01-01',
    });
  });

  it('monthly produces one calendar month', () => {
    expect(periodBounds('monthly', { year: 2025, sub: 3 })).toEqual({
      start: '2025-03-01',
      end: '2025-04-01',
    });
  });

  it('monthly rolls into the next year on December', () => {
    expect(periodBounds('monthly', { year: 2025, sub: 12 })).toEqual({
      start: '2025-12-01',
      end: '2026-01-01',
    });
  });

  it('quarterly Q1 = Jan-Apr', () => {
    expect(periodBounds('quarterly', { year: 2025, sub: 1 })).toEqual({
      start: '2025-01-01',
      end: '2025-04-01',
    });
  });

  it('quarterly Q4 rolls into next year', () => {
    expect(periodBounds('quarterly', { year: 2025, sub: 4 })).toEqual({
      start: '2025-10-01',
      end: '2026-01-01',
    });
  });

  it('semiannual H1 = Jan-Jul', () => {
    expect(periodBounds('semiannual', { year: 2025, sub: 1 })).toEqual({
      start: '2025-01-01',
      end: '2025-07-01',
    });
  });

  it('semiannual H2 rolls into next year', () => {
    expect(periodBounds('semiannual', { year: 2025, sub: 2 })).toEqual({
      start: '2025-07-01',
      end: '2026-01-01',
    });
  });

  it('falls back to sub=1 when monthly period.sub is undefined', () => {
    expect(periodBounds('monthly', { year: 2025 })).toEqual({
      start: '2025-01-01',
      end: '2025-02-01',
    });
  });

  it('pads single-digit months with a leading zero', () => {
    expect(periodBounds('monthly', { year: 2025, sub: 7 }).start).toBe(
      '2025-07-01',
    );
  });
});
