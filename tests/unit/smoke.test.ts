import { describe, it, expect } from 'vitest';
import { assert, assertDefined } from '@/lib/assert';

describe('phase 1 smoke', () => {
  it('toolchain runs', () => {
    expect(1 + 1).toBe(2);
  });
});

describe('assert', () => {
  it('passes when condition is truthy', () => {
    expect(() => assert(true, 'ok')).not.toThrow();
  });
  it('throws with message when condition is falsy', () => {
    expect(() => assert(false, 'boom')).toThrow('Invariant failed: boom');
  });
});

describe('assertDefined', () => {
  it('returns the value when defined', () => {
    expect(assertDefined(42, 'x')).toBe(42);
    expect(assertDefined('', 'empty-string-is-defined')).toBe('');
    expect(assertDefined(0, 'zero-is-defined')).toBe(0);
  });
  it('throws for null', () => {
    expect(() => assertDefined<number>(null, 'null case')).toThrow();
  });
  it('throws for undefined', () => {
    expect(() => assertDefined<number>(undefined, 'undef case')).toThrow();
  });
});
