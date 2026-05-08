import { describe, it, expect } from 'vitest';
import {
  formatAxisLabel,
  formatBucketedDate,
} from '@/widgets/chart-axis-config';

describe('formatAxisLabel', () => {
  it('formats Date instances as DD.MM.YYYY in UTC', () => {
    expect(formatAxisLabel(new Date(Date.UTC(2024, 6, 2)))).toBe('02.07.2024');
  });

  it('formats ISO YYYY-MM-DD strings to DD.MM.YYYY', () => {
    expect(formatAxisLabel('2024-07-02')).toBe('02.07.2024');
    expect(formatAxisLabel('2024-12-31T15:30:00')).toBe('31.12.2024');
  });

  it('formats epoch numbers (ms) as DD.MM.YYYY', () => {
    const ms = Date.UTC(2024, 0, 5);
    expect(formatAxisLabel(ms)).toBe('05.01.2024');
  });

  it('formats bigint epochs as DD.MM.YYYY', () => {
    const ms = Date.UTC(2025, 4, 4);
    expect(formatAxisLabel(BigInt(ms))).toBe('04.05.2025');
  });

  it('returns the bigint as a string when it is not a valid epoch', () => {
    // Past Date's max — falls through to bigint stringify (legible) instead
    // of "Invalid Date" garbage.
    const tooLarge = BigInt(Number.MAX_SAFE_INTEGER) * 1000n;
    const out = formatAxisLabel(tooLarge);
    expect(out).toBe(tooLarge.toString());
  });

  it('passes plain category strings through unchanged', () => {
    expect(formatAxisLabel('Istanbul')).toBe('Istanbul');
  });

  it('returns "—" for nullish', () => {
    expect(formatAxisLabel(null)).toBe('—');
    expect(formatAxisLabel(undefined)).toBe('—');
  });
});

describe('formatBucketedDate', () => {
  it('truncates to year for the year bucket', () => {
    expect(formatBucketedDate(new Date(Date.UTC(2024, 6, 2)), 'year')).toBe(
      '2024',
    );
    expect(formatBucketedDate('2024-07-02', 'year')).toBe('2024');
  });

  it('truncates to MM.YYYY for the month bucket', () => {
    expect(formatBucketedDate(new Date(Date.UTC(2024, 6, 2)), 'month')).toBe(
      '07.2024',
    );
    expect(formatBucketedDate('2024-07-02', 'month')).toBe('07.2024');
  });

  it('keeps full DD.MM.YYYY for the day bucket', () => {
    expect(formatBucketedDate(new Date(Date.UTC(2024, 6, 2)), 'day')).toBe(
      '02.07.2024',
    );
  });
});
