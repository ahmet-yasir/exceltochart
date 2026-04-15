import {
  usePinnedFiltersStore,
  type SlotDraft,
} from '@/store/pinned-filters-store';

type Props = {
  column: string;
};

/**
 * Pinned date slot: inline From/To date inputs. Writes a `between` draft when
 * both inputs are filled; clears when either is empty.
 */
export function DateSlot({ column }: Props): JSX.Element {
  const draft = usePinnedFiltersStore((s) => s.drafts[column]);
  const setDraft = usePinnedFiltersStore((s) => s.setDraft);

  const [from, to] = readRange(draft);

  function emit(nextFrom: string, nextTo: string): void {
    if (!nextFrom || !nextTo) {
      setDraft(column, null);
      return;
    }
    const next: SlotDraft = {
      operator: 'between',
      value: [nextFrom, nextTo],
    };
    setDraft(column, next);
  }

  return (
    <div className="flex gap-1 items-stretch">
      <input
        type="date"
        value={from}
        onChange={(e) => emit(e.target.value, to)}
        aria-label={`${column} başlangıç`}
        className="flex-1 min-w-0 text-xs p-1 rounded"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          color: 'var(--color-fg)',
        }}
      />
      <input
        type="date"
        value={to}
        onChange={(e) => emit(from, e.target.value)}
        aria-label={`${column} bitiş`}
        className="flex-1 min-w-0 text-xs p-1 rounded"
        style={{
          background: 'var(--color-surface)',
          border: '1px solid var(--color-border)',
          color: 'var(--color-fg)',
        }}
      />
      <button
        type="button"
        onClick={() => setDraft(column, null)}
        disabled={!from && !to}
        aria-label={`${column} tarihi sıfırla`}
        className="text-xs px-1.5 rounded disabled:opacity-40"
        style={{
          border: '1px solid var(--color-border)',
          color: 'var(--color-muted)',
        }}
      >
        ×
      </button>
    </div>
  );
}

function readRange(draft: SlotDraft | null | undefined): [string, string] {
  if (!draft || draft.operator !== 'between' || !Array.isArray(draft.value)) {
    return ['', ''];
  }
  const [a, b] = draft.value as Array<string | number>;
  return [a == null ? '' : String(a), b == null ? '' : String(b)];
}
