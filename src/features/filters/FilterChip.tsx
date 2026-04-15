import type { FilterExpression } from '@/types/query';

type FilterChipProps = {
  filter: FilterExpression;
  onRemove: () => void;
};

/**
 * Render a compact text fragment for the filter value part of the chip.
 * Returns `null` when the chip renders the column + count inline instead
 * (multi-select `in` filters — see `renderBody`).
 */
function formatValue(filter: FilterExpression): string {
  const { operator, value } = filter;
  if (operator === 'is_null') return 'is empty';
  if (operator === 'is_not_null') return 'is not empty';
  if (operator === 'not_in') return `not in [${(value as Array<string | number>).join(', ')}]`;
  if (operator === 'between') {
    const [lo, hi] = value as [string | number, string | number];
    return `${lo} – ${hi}`;
  }
  if (operator === 'contains') return `contains "${value}"`;
  if (operator === 'not_contains') return `!contains "${value}"`;

  const opLabels: Record<string, string> = {
    eq: '=', neq: '!=', gt: '>', gte: '>=', lt: '<', lte: '<=',
  };
  return `${opLabels[operator] ?? operator} ${String(value)}`;
}

function renderBody(filter: FilterExpression): string {
  // Numeric-only "Column: N" for multi-select chips (D-012).
  if (filter.operator === 'in') {
    const count = Array.isArray(filter.value) ? filter.value.length : 0;
    return `${filter.column}: ${count}`;
  }
  return `${filter.column} ${formatValue(filter)}`;
}

export function FilterChip({ filter, onRemove }: FilterChipProps): JSX.Element {
  const isDrilldown = filter.source === 'drilldown';

  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium max-w-[240px]"
      style={{
        background: isDrilldown ? 'var(--color-accent)' : 'var(--color-surface)',
        color: isDrilldown ? '#ffffff' : 'var(--color-fg)',
        border: isDrilldown ? 'none' : '1px solid var(--color-border)',
      }}
    >
      <span className="truncate">{renderBody(filter)}</span>
      <button
        type="button"
        onClick={onRemove}
        className="ml-0.5 hover:opacity-70 flex-shrink-0"
        aria-label={`Remove filter: ${filter.column}`}
        style={{ lineHeight: 1 }}
      >
        &times;
      </button>
    </span>
  );
}
