import { describe, it, expect } from 'vitest';
import { recordCrash, type CrashTracker } from '@/engine/crash-tracker';

function makeTracker(): CrashTracker {
  return { events: [] };
}

describe('recordCrash', () => {
  it('reports countInWindow = 1 on the first crash', () => {
    const t = makeTracker();
    expect(recordCrash(t, 1000)).toEqual({ poisoned: false, countInWindow: 1 });
  });

  it('does not poison on two crashes inside the window', () => {
    const t = makeTracker();
    recordCrash(t, 1000);
    expect(recordCrash(t, 5000)).toEqual({ poisoned: false, countInWindow: 2 });
  });

  it('poisons on the third crash inside a 10s window', () => {
    const t = makeTracker();
    recordCrash(t, 0);
    recordCrash(t, 1000);
    expect(recordCrash(t, 9000)).toEqual({ poisoned: true, countInWindow: 3 });
  });

  it('evicts crashes older than the window before counting', () => {
    const t = makeTracker();
    recordCrash(t, 0);
    recordCrash(t, 1000);
    // 11 s after the first crash — both old crashes (0 and 1000) are now
    // outside the 10s window relative to `now=11001`. The 11001 event
    // resets the count to 1.
    expect(recordCrash(t, 11001)).toEqual({ poisoned: false, countInWindow: 1 });
  });

  it('keeps crashes exactly at the window boundary (now - first <= WINDOW_MS)', () => {
    const t = makeTracker();
    recordCrash(t, 0);
    recordCrash(t, 5000);
    // 0 is exactly 10s old — kept (predicate is strict `>`), so this is
    // the third crash and trips the poison.
    expect(recordCrash(t, 10000)).toEqual({ poisoned: true, countInWindow: 3 });
  });

  it('treats events that drift past the window as fresh starts', () => {
    const t = makeTracker();
    recordCrash(t, 0);
    recordCrash(t, 20000);
    expect(recordCrash(t, 25000)).toEqual({ poisoned: false, countInWindow: 2 });
  });

  it('mutates the tracker in place so callers can persist state', () => {
    const t = makeTracker();
    recordCrash(t, 1000);
    recordCrash(t, 2000);
    expect(t.events).toEqual([1000, 2000]);
  });
});
