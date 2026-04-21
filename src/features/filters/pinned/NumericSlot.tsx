import { useMemo } from 'react';
import {
  usePinnedFiltersStore,
  type SlotDraft,
} from '@/store/pinned-filters-store';
import type { FilterOperator } from '@/types/query';
import { NULLARY_OPS, NUMERIC_OPS, parseValue } from '../column-types';

type Props = {
  column: string;
  sqlType: string;
};

/**
 * Pinned numeric slot: operator picker + one or two value inputs (two for
 * `between`). Writes through to the pinned-filters store draft on every
 * keystroke; the global Apply button performs the commit.
 */
export function NumericSlot({ column, sqlType }: Props): JSX.Element {
  const draft = usePinnedFiltersStore((s) => s.drafts[column]);
  const setDraft = usePinnedFiltersStore((s) => s.setDraft);

  const { operator, primary, secondary } = useMemo(
    () => readDraft(draft),
    [draft],
  );
  const isBetween = operator === 'between';
  const isNullary = NULLARY_OPS.has(operator);

  function emit(op: FilterOperator, v1: string, v2: string): void {
    if (NULLARY_OPS.has(op)) {
      setDraft(column, { operator: op, value: null });
      return;
    }
    if (op === 'between') {
      setDraft(column, {
        operator: 'between',
        value: [
          v1 ? parseValue(v1, sqlType) : '',
          v2 ? parseValue(v2, sqlType) : '',
        ],
      });
      return;
    }
    setDraft(column, {
      operator: op,
      value: v1 ? parseValue(v1, sqlType) : '',
    });
  }

  function clear(): void {
    setDraft(column, null);
  }

  return (
    <div className="flex gap-1 items-stretch">
      <div className="flex flex-col gap-0.5 shrink-0">
        <label
          className="text-[10px]"
          style={{ color: 'var(--color-muted)' }}
        >
          Koşul
        </label>
        <select
          value={operator}
          onChange={(e) =>
            emit(e.target.value as FilterOperator, primary, secondary)
          }
          aria-label={`${column} operatörü`}
          className="w-full text-xs p-1 rounded"
          style={{
            background: 'var(--color-surface)',
            border: '1px solid var(--color-border)',
            color: 'var(--color-fg)',
          }}
        >
          {NUMERIC_OPS.map((op) => (
            <option key={op.value} value={op.value}>
              {op.label}
            </option>
          ))}
        </select>
      </div>
      {!isNullary && (
        <div className="flex flex-col flex-1 min-w-0 gap-0.5">
          <label
            className="text-[10px]"
            style={{ color: 'var(--color-muted)' }}
          >
            {isBetween ? 'Min Değer' : 'Değer'}
          </label>
          <input
            type="number"
            value={primary}
            onChange={(e) => emit(operator, e.target.value, secondary)}
            placeholder={isBetween ? 'Min' : 'Değer'}
            aria-label={`${column} değer`}
            className="w-full text-xs p-1 rounded"
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              color: 'var(--color-fg)',
            }}
          />
        </div>
      )}
      {isBetween && (
        <div className="flex flex-col flex-1 min-w-0 gap-0.5">
          <label
            className="text-[10px]"
            style={{ color: 'var(--color-muted)' }}
          >
            Max Değer
          </label>
          <input
            type="number"
            value={secondary}
            onChange={(e) => emit(operator, primary, e.target.value)}
            placeholder="Max"
            aria-label={`${column} üst değer`}
            className="w-full text-xs p-1 rounded"
            style={{
              background: 'var(--color-surface)',
              border: '1px solid var(--color-border)',
              color: 'var(--color-fg)',
            }}
          />
        </div>
      )}
      <button
        type="button"
        onClick={clear}
        disabled={!draft}
        aria-label={`${column} sıfırla`}
        className="text-xs px-1.5 rounded disabled:opacity-40 self-end mb-0.5"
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

function readDraft(draft: SlotDraft | null | undefined): {
  operator: FilterOperator;
  primary: string;
  secondary: string;
} {
  if (!draft) return { operator: 'eq', primary: '', secondary: '' };
  if (draft.operator === 'between' && Array.isArray(draft.value)) {
    const [a, b] = draft.value as Array<string | number>;
    return {
      operator: 'between',
      primary: a == null ? '' : String(a),
      secondary: b == null ? '' : String(b),
    };
  }
  return {
    operator: draft.operator,
    primary:
      draft.value == null || Array.isArray(draft.value)
        ? ''
        : String(draft.value),
    secondary: '',
  };
}
