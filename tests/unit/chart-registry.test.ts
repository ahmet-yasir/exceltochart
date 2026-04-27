import { describe, it, expect, beforeEach } from 'vitest';
import {
  registerChart,
  listCharts,
  _resetRegistryForTests,
} from '@/features/export/chart-registry';

const fakeInstance = (): null => null;

describe('chart-registry', () => {
  beforeEach(() => {
    _resetRegistryForTests();
  });

  it('register adds an entry and listCharts returns it in insertion order', () => {
    registerChart({ id: 'a', title: 'A', getInstance: fakeInstance });
    registerChart({ id: 'b', title: 'B', getInstance: fakeInstance });
    const list = listCharts();
    expect(list.map((e) => e.id)).toEqual(['a', 'b']);
    expect(list.map((e) => e.title)).toEqual(['A', 'B']);
  });

  it('returns an unregister function that removes the entry', () => {
    const unregister = registerChart({
      id: 'a',
      title: 'A',
      getInstance: fakeInstance,
    });
    expect(listCharts()).toHaveLength(1);
    unregister();
    expect(listCharts()).toHaveLength(0);
  });

  it('re-registering the same id replaces the previous entry', () => {
    registerChart({ id: 'a', title: 'first', getInstance: fakeInstance });
    registerChart({ id: 'a', title: 'second', getInstance: fakeInstance });
    expect(listCharts()).toHaveLength(1);
    expect(listCharts()[0]?.title).toBe('second');
  });

  it('stale unregister calls do not clobber a re-registered entry', () => {
    const stale = registerChart({
      id: 'a',
      title: 'first',
      getInstance: fakeInstance,
    });
    registerChart({ id: 'a', title: 'second', getInstance: fakeInstance });
    // Old unregister fires after the re-register — should be a no-op, not
    // a wipe of the live entry.
    stale();
    const list = listCharts();
    expect(list).toHaveLength(1);
    expect(list[0]?.title).toBe('second');
  });

  it('listCharts returns a fresh array each call (caller can mutate safely)', () => {
    registerChart({ id: 'a', title: 'A', getInstance: fakeInstance });
    const a = listCharts();
    const b = listCharts();
    expect(a).not.toBe(b);
    expect(a).toEqual(b);
  });
});
