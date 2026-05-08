import { describe, it, expect } from 'vitest';
import { formatPeriod } from '@/features/compare/format-period';

// Minimal stub for i18next's TFunction. Returns a stable label per key
// so tests don't depend on real translation files.
const tStub = ((key: string) => {
  const map: Record<string, string> = {
    'mode.month.1': 'Ocak',
    'mode.month.3': 'Mart',
    'mode.month.12': 'Aralık',
  };
  return map[key] ?? key;
}) as unknown as Parameters<typeof formatPeriod>[0];

describe('formatPeriod', () => {
  it('renders yearly as bare year', () => {
    expect(formatPeriod(tStub, 'yearly', { year: 2025 })).toBe('2025');
  });

  it('renders monthly as "Month Year"', () => {
    expect(formatPeriod(tStub, 'monthly', { year: 2025, sub: 3 })).toBe(
      'Mart 2025',
    );
  });

  it('renders quarterly as "Q# Year"', () => {
    expect(formatPeriod(tStub, 'quarterly', { year: 2024, sub: 2 })).toBe(
      'Q2 2024',
    );
  });

  it('renders semiannual as "H# Year"', () => {
    expect(formatPeriod(tStub, 'semiannual', { year: 2024, sub: 1 })).toBe(
      'H1 2024',
    );
  });

  it('falls back to sub=1 when undefined on a granularity that needs it', () => {
    expect(formatPeriod(tStub, 'monthly', { year: 2025 })).toBe('Ocak 2025');
    expect(formatPeriod(tStub, 'quarterly', { year: 2025 })).toBe('Q1 2025');
    expect(formatPeriod(tStub, 'semiannual', { year: 2025 })).toBe('H1 2025');
  });

  it('ignores sub for yearly granularity', () => {
    expect(formatPeriod(tStub, 'yearly', { year: 2025, sub: 99 })).toBe('2025');
  });
});
