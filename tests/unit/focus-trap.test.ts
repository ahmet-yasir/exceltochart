import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { findFocusable, nextFocusTarget } from '@/lib/focus-trap';

let root: HTMLDivElement;

beforeEach(() => {
  root = document.createElement('div');
  document.body.appendChild(root);
});

afterEach(() => {
  root.remove();
});

describe('findFocusable', () => {
  it('returns standard tab-stops in DOM order', () => {
    root.innerHTML = `
      <button id="b1">a</button>
      <a id="a1" href="#">b</a>
      <input id="i1" />
      <select id="s1"></select>
      <textarea id="t1"></textarea>
    `;
    expect(findFocusable(root).map((el) => el.id)).toEqual([
      'b1',
      'a1',
      'i1',
      's1',
      't1',
    ]);
  });

  it('skips disabled elements', () => {
    root.innerHTML = `
      <button id="b1" disabled>a</button>
      <button id="b2">b</button>
      <input id="i1" disabled />
    `;
    expect(findFocusable(root).map((el) => el.id)).toEqual(['b2']);
  });

  it('skips elements with tabindex=-1', () => {
    root.innerHTML = `
      <div id="d1" tabindex="-1">a</div>
      <div id="d2" tabindex="0">b</div>
      <button id="b1">c</button>
    `;
    expect(findFocusable(root).map((el) => el.id)).toEqual(['d2', 'b1']);
  });

  it('skips type=hidden inputs', () => {
    root.innerHTML = `
      <input id="i1" type="hidden" />
      <input id="i2" />
    `;
    expect(findFocusable(root).map((el) => el.id)).toEqual(['i2']);
  });

  it('skips elements hidden via the hidden attribute', () => {
    root.innerHTML = `
      <button id="b1" hidden>a</button>
      <button id="b2">b</button>
    `;
    expect(findFocusable(root).map((el) => el.id)).toEqual(['b2']);
  });

  it('returns an empty list for an empty container', () => {
    expect(findFocusable(root)).toEqual([]);
  });
});

describe('nextFocusTarget', () => {
  function makeItems(): HTMLElement[] {
    return [
      document.createElement('button'),
      document.createElement('button'),
      document.createElement('button'),
    ];
  }

  it('returns null when there are no items', () => {
    expect(nextFocusTarget([], null, false)).toBeNull();
  });

  it('jumps to the first item when focus is outside (Tab)', () => {
    const items = makeItems();
    expect(nextFocusTarget(items, null, false)).toBe(items[0]);
  });

  it('jumps to the last item when focus is outside (Shift+Tab)', () => {
    const items = makeItems();
    expect(nextFocusTarget(items, null, true)).toBe(items[2]);
  });

  it('moves to the next item on Tab', () => {
    const items = makeItems();
    expect(nextFocusTarget(items, items[1]!, false)).toBe(items[2]);
  });

  it('moves to the previous item on Shift+Tab', () => {
    const items = makeItems();
    expect(nextFocusTarget(items, items[1]!, true)).toBe(items[0]);
  });

  it('wraps from the last to the first on Tab', () => {
    const items = makeItems();
    expect(nextFocusTarget(items, items[2]!, false)).toBe(items[0]);
  });

  it('wraps from the first to the last on Shift+Tab', () => {
    const items = makeItems();
    expect(nextFocusTarget(items, items[0]!, true)).toBe(items[2]);
  });

  it('treats an unknown current as outside-the-trap', () => {
    const items = makeItems();
    const stranger = document.createElement('button');
    expect(nextFocusTarget(items, stranger, false)).toBe(items[0]);
  });
});
