import { describe, it, expect } from 'vitest';
import { sanitizeFileName } from '@/lib/sanitize-filename';

describe('sanitizeFileName', () => {
  it('keeps Turkish letters intact', () => {
    expect(sanitizeFileName('Üretim Raporu')).toBe('Üretim_Raporu');
    expect(sanitizeFileName('Çağdaş İşler')).toBe('Çağdaş_İşler');
  });

  it('replaces Windows-reserved chars with an underscore', () => {
    expect(sanitizeFileName('a/b\\c:d*e?f"g<h>i|j')).toBe(
      'a_b_c_d_e_f_g_h_i_j',
    );
  });

  it('collapses runs of underscores', () => {
    expect(sanitizeFileName('a   b')).toBe('a_b');
    expect(sanitizeFileName('a___b')).toBe('a_b');
  });

  it('strips trailing dots and spaces', () => {
    expect(sanitizeFileName('foo. ')).toBe('foo');
    expect(sanitizeFileName('foo...')).toBe('foo');
  });

  it('returns empty string for whitespace-only input', () => {
    expect(sanitizeFileName('')).toBe('');
    expect(sanitizeFileName('   ')).toBe('');
  });
});
