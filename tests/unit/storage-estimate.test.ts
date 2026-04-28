import { describe, it, expect } from 'vitest';
import {
  classifyStorage,
  formatBytes,
  WARN_THRESHOLD,
  BLOCK_THRESHOLD,
} from '@/lib/storage-estimate';

describe('classifyStorage', () => {
  it('returns "unknown" when usage is missing', () => {
    expect(classifyStorage(null, 1000).status).toBe('unknown');
  });

  it('returns "unknown" when quota is missing', () => {
    expect(classifyStorage(500, null).status).toBe('unknown');
  });

  it('returns "unknown" when quota is zero (avoids divide-by-zero)', () => {
    expect(classifyStorage(0, 0).status).toBe('unknown');
  });

  it('returns "ok" below the warn threshold', () => {
    const r = classifyStorage(40, 100);
    expect(r.status).toBe('ok');
    expect(r.usageRatio).toBeCloseTo(0.4);
  });

  it('returns "warn" exactly at the warn threshold', () => {
    expect(classifyStorage(WARN_THRESHOLD * 100, 100).status).toBe('warn');
  });

  it('returns "warn" between warn and block thresholds', () => {
    expect(classifyStorage(85, 100).status).toBe('warn');
    expect(classifyStorage(94, 100).status).toBe('warn');
  });

  it('returns "block" exactly at the block threshold', () => {
    expect(classifyStorage(BLOCK_THRESHOLD * 100, 100).status).toBe('block');
  });

  it('returns "block" above the block threshold', () => {
    expect(classifyStorage(99, 100).status).toBe('block');
    expect(classifyStorage(100, 100).status).toBe('block');
  });

  it('reports the raw usage and quota in bytes', () => {
    const r = classifyStorage(1234, 9999);
    expect(r.usageBytes).toBe(1234);
    expect(r.quotaBytes).toBe(9999);
  });

  it('treats undefined the same as null', () => {
    expect(classifyStorage(undefined, 1000).status).toBe('unknown');
    expect(classifyStorage(500, undefined).status).toBe('unknown');
  });
});

describe('formatBytes', () => {
  it('returns em dash for null', () => {
    expect(formatBytes(null)).toBe('—');
  });

  it('keeps bytes integer', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
  });

  it('promotes to KB at 1024', () => {
    expect(formatBytes(1024)).toBe('1.0 KB');
  });

  it('uses MB / GB / TB as appropriate', () => {
    expect(formatBytes(1024 * 1024)).toBe('1.0 MB');
    expect(formatBytes(1024 * 1024 * 1024)).toBe('1.0 GB');
    expect(formatBytes(1024 ** 4)).toBe('1.0 TB');
  });

  it('drops the decimal at three-digit values', () => {
    expect(formatBytes(150 * 1024 * 1024)).toBe('150 MB');
  });
});
