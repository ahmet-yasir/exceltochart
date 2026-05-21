import { describe, it, expect } from 'vitest';
import {
  approxCellLen,
  autoColumnWidth,
  coerceToDate,
  dateNumFmt,
  isDateSqlType,
  pickInlineDeltaFmt,
  pickInlineNumericFmt,
  pickNumericNumFmt,
  toCellValue,
} from '@/engine/excel/helpers';

/**
 * Lock the helpers extracted from `build-export-workbook.ts` during R-3,
 * with special attention to the microsecond-epoch guard inside
 * `coerceToDate`. DuckDB-WASM returns TIMESTAMP values as μs on some
 * builds; before the guard `new Date(microsecondValue)` landed in year
 * 50000+ and Excel rendered garbage. After R-3 the helper divides by
 * 1000 once the value exceeds the ms-epoch upper bound.
 */

describe('coerceToDate', () => {
  it('returns null for null / undefined', () => {
    expect(coerceToDate(null)).toBeNull();
    expect(coerceToDate(undefined)).toBeNull();
  });

  it('passes Date instances through unchanged', () => {
    const d = new Date('2025-03-21T10:00:00Z');
    expect(coerceToDate(d)).toBe(d);
  });

  it('treats numbers below the ms upper bound as ms epochs', () => {
    // 2025-03-21T00:00:00Z = 1742515200000 ms
    const ms = 1742515200000;
    const result = coerceToDate(ms);
    expect(result).toBeInstanceOf(Date);
    expect((result as Date).getUTCFullYear()).toBe(2025);
    expect((result as Date).getUTCMonth() + 1).toBe(3);
    expect((result as Date).getUTCDate()).toBe(21);
  });

  it('divides numbers past the ms upper bound by 1000 (microsecond epoch guard)', () => {
    // Same instant in μs: 1742515200000 * 1000 = 1.74251520e18, but
    // Number can't hold that exactly. Use a clearly μs-range value
    // that is still finite and rounds correctly.
    const us = 1_742_515_200_000_000; // 2025-03-21 in microseconds
    const result = coerceToDate(us);
    expect(result).toBeInstanceOf(Date);
    expect((result as Date).getUTCFullYear()).toBe(2025);
    expect((result as Date).getUTCMonth() + 1).toBe(3);
    expect((result as Date).getUTCDate()).toBe(21);
  });

  it('applies the same μs guard to bigint inputs', () => {
    const us = 1_742_515_200_000_000n;
    const result = coerceToDate(us);
    expect(result).toBeInstanceOf(Date);
    expect((result as Date).getUTCFullYear()).toBe(2025);
  });

  it('passes through values that are neither dates nor finite numbers', () => {
    expect(coerceToDate('hello')).toBe('hello');
    expect(coerceToDate(true)).toBe(true);
    expect(coerceToDate({ a: 1 })).toEqual({ a: 1 });
  });

  it('does NOT divide a borderline ms value that is still in range', () => {
    // 1e14 is the cutoff. 1e14 - 1 must still be treated as ms.
    const borderline = 1e14 - 1;
    const result = coerceToDate(borderline);
    expect(result).toBeInstanceOf(Date);
    // 1e14 ms ≈ year 5138, so a borderline value should still be year 5138
    // — confirming the helper did NOT divide by 1000.
    const year = (result as Date).getUTCFullYear();
    expect(year).toBeGreaterThan(5000);
  });
});

describe('isDateSqlType / dateNumFmt', () => {
  it('classifies DATE and TIMESTAMP families as date', () => {
    expect(isDateSqlType('DATE')).toBe(true);
    expect(isDateSqlType('TIMESTAMP')).toBe(true);
    expect(isDateSqlType('TIMESTAMP_NS')).toBe(true);
    expect(isDateSqlType('TIMESTAMP WITH TIME ZONE')).toBe(true);
    expect(isDateSqlType('VARCHAR')).toBe(false);
    expect(isDateSqlType(undefined)).toBe(false);
  });

  it('picks the right numFmt per family', () => {
    expect(dateNumFmt('DATE')).toBe('dd.mm.yyyy');
    expect(dateNumFmt('TIMESTAMP')).toBe('dd.mm.yyyy hh:mm');
    expect(dateNumFmt('TIMESTAMP_NS')).toBe('dd.mm.yyyy hh:mm');
  });
});

describe('pickInlineNumericFmt', () => {
  it('emits #,##0 for integers and bigints', () => {
    expect(pickInlineNumericFmt(0)).toBe('#,##0');
    expect(pickInlineNumericFmt(42)).toBe('#,##0');
    expect(pickInlineNumericFmt(-7)).toBe('#,##0');
    expect(pickInlineNumericFmt(123n)).toBe('#,##0');
  });

  it('emits #,##0.## for fractional numbers', () => {
    expect(pickInlineNumericFmt(1.5)).toBe('#,##0.##');
    expect(pickInlineNumericFmt(-0.01)).toBe('#,##0.##');
  });

  it('returns null for non-numeric values', () => {
    expect(pickInlineNumericFmt('x')).toBeNull();
    expect(pickInlineNumericFmt(null)).toBeNull();
    expect(pickInlineNumericFmt(undefined)).toBeNull();
    expect(pickInlineNumericFmt(NaN)).toBeNull();
  });
});

describe('pickInlineDeltaFmt', () => {
  it('emits signed integer format for integers', () => {
    expect(pickInlineDeltaFmt(0)).toBe('+#,##0;-#,##0');
    expect(pickInlineDeltaFmt(100)).toBe('+#,##0;-#,##0');
    expect(pickInlineDeltaFmt(-50)).toBe('+#,##0;-#,##0');
  });

  it('emits signed fractional format for non-integers', () => {
    expect(pickInlineDeltaFmt(1.5)).toBe('+#,##0.##;-#,##0.##');
  });
});

describe('pickNumericNumFmt', () => {
  it('returns null when sqlType is missing', () => {
    expect(pickNumericNumFmt(undefined, [[1]], 0)).toBeNull();
  });

  it('always picks #,##0 for integer SQL types', () => {
    expect(pickNumericNumFmt('INTEGER', [[1]], 0)).toBe('#,##0');
    expect(pickNumericNumFmt('BIGINT', [[1n]], 0)).toBe('#,##0');
  });

  it('scans rows for float types and switches to #,##0.## on a fractional value', () => {
    expect(pickNumericNumFmt('DOUBLE', [[1], [2], [3]], 0)).toBe('#,##0');
    expect(pickNumericNumFmt('DOUBLE', [[1], [2.5], [3]], 0)).toBe('#,##0.##');
    expect(pickNumericNumFmt('DECIMAL(10,2)', [[1], [2.5]], 0)).toBe('#,##0.##');
  });

  it('returns null for non-numeric SQL types', () => {
    expect(pickNumericNumFmt('VARCHAR', [['a']], 0)).toBeNull();
  });
});

describe('approxCellLen / autoColumnWidth', () => {
  it('returns fixed widths for date / timestamp', () => {
    expect(approxCellLen(new Date(), true, false)).toBe(10);
    expect(approxCellLen(new Date(), true, true)).toBe(16);
  });

  it('falls back to string length for everything else', () => {
    expect(approxCellLen('hello', false, false)).toBe(5);
    // Numbers are passed through toLocaleString('en-US'), so 12345
    // renders as "12,345" (6 chars including the thousands separator).
    expect(approxCellLen(12345, false, false)).toBe(6);
    expect(approxCellLen(999, false, false)).toBe(3);
    expect(approxCellLen(null, false, false)).toBe(0);
  });

  it('caps autoColumnWidth at the configured max', () => {
    const header = 'a';
    const longRows: Array<[string]> = Array.from({ length: 10 }, () => [
      'x'.repeat(200),
    ]);
    expect(autoColumnWidth(header, longRows, 0, false, false)).toBe(50);
  });

  it('uses at least MIN_COL_WIDTH', () => {
    expect(autoColumnWidth('a', [['b']], 0, false, false)).toBeGreaterThanOrEqual(8);
  });
});

describe('toCellValue', () => {
  it('coerces bigints to numbers', () => {
    expect(toCellValue(42n)).toBe(42);
  });

  it('passes through primitives + Date', () => {
    expect(toCellValue('x')).toBe('x');
    expect(toCellValue(1)).toBe(1);
    expect(toCellValue(true)).toBe(true);
    const d = new Date();
    expect(toCellValue(d)).toBe(d);
  });

  it('returns null for null', () => {
    expect(toCellValue(null)).toBeNull();
    expect(toCellValue(undefined)).toBeNull();
  });

  it('falls back to String() for objects', () => {
    expect(toCellValue({ toString: () => 'obj' })).toBe('obj');
  });
});
