import { describe, it, expect, beforeEach } from 'vitest';
import { useModeStore } from '@/store/mode-store';

describe('useModeStore', () => {
  beforeEach(() => {
    useModeStore.setState({ mode: 'normal' });
  });

  it('defaults to normal mode', () => {
    expect(useModeStore.getState().mode).toBe('normal');
  });

  it('switches to compare via setMode', async () => {
    await useModeStore.getState().setMode('compare');
    expect(useModeStore.getState().mode).toBe('compare');
  });

  it('switches back to normal', async () => {
    await useModeStore.getState().setMode('compare');
    await useModeStore.getState().setMode('normal');
    expect(useModeStore.getState().mode).toBe('normal');
  });
});

describe('layoutKey', () => {
  it('produces a stable composite key for (datasetId, mode) pairs', async () => {
    const { layoutKey } = await import('@/persistence/config-db');
    expect(layoutKey('ds1', 'normal')).toBe('ds1|normal');
    expect(layoutKey('ds1', 'compare')).toBe('ds1|compare');
  });

  it('separates datasets even when mode matches', async () => {
    const { layoutKey } = await import('@/persistence/config-db');
    expect(layoutKey('ds1', 'normal')).not.toBe(layoutKey('ds2', 'normal'));
  });
});
