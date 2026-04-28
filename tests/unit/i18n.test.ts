import { describe, it, expect } from 'vitest';
import tr from '@/i18n/locales/tr/common.json';
import en from '@/i18n/locales/en/common.json';

/**
 * Walk a nested JSON object and return every leaf path (dot-notation).
 * `{ a: { b: 1, c: 2 } }` → `['a.b', 'a.c']`.
 */
function flattenKeys(
  obj: Record<string, unknown>,
  prefix: string = '',
): string[] {
  const out: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (
      value !== null &&
      typeof value === 'object' &&
      !Array.isArray(value)
    ) {
      out.push(...flattenKeys(value as Record<string, unknown>, path));
    } else {
      out.push(path);
    }
  }
  return out.sort();
}

describe('i18n catalogues', () => {
  it('expose the same set of keys in tr and en', () => {
    const trKeys = flattenKeys(tr);
    const enKeys = flattenKeys(en);
    const inTrOnly = trKeys.filter((k) => !enKeys.includes(k));
    const inEnOnly = enKeys.filter((k) => !trKeys.includes(k));
    expect({ inTrOnly, inEnOnly }).toEqual({ inTrOnly: [], inEnOnly: [] });
  });

  it('have non-empty string values for every key in both locales', () => {
    for (const [name, cat] of [
      ['tr', tr],
      ['en', en],
    ] as const) {
      const flat = flattenKeys(cat);
      for (const path of flat) {
        const parts = path.split('.');
        let cur: unknown = cat;
        for (const p of parts) {
          cur = (cur as Record<string, unknown>)[p];
        }
        expect(cur, `${name}: ${path}`).toBeTypeOf('string');
        expect((cur as string).length, `${name}: ${path}`).toBeGreaterThan(0);
      }
    }
  });

  it('preserve interpolation placeholders across both locales', () => {
    function placeholders(s: string): string[] {
      return Array.from(s.matchAll(/\{\{(\w+)\}\}/g)).map((m) => m[1]!).sort();
    }

    function walk(
      a: Record<string, unknown>,
      b: Record<string, unknown>,
      prefix: string = '',
    ): void {
      for (const key of Object.keys(a)) {
        const path = prefix ? `${prefix}.${key}` : key;
        const av = a[key];
        const bv = b[key];
        if (typeof av === 'string' && typeof bv === 'string') {
          expect(placeholders(av), path).toEqual(placeholders(bv));
        } else if (av && typeof av === 'object' && bv && typeof bv === 'object') {
          walk(
            av as Record<string, unknown>,
            bv as Record<string, unknown>,
            path,
          );
        }
      }
    }

    walk(tr, en);
  });
});
