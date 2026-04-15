import type { QuerySpec } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { WidgetContainer } from './WidgetContainer';

type KpiCardProps = {
  title: string;
  spec: QuerySpec;
  /** Optional label shown below the big number. */
  label?: string;
  /** Format function for the metric value. Defaults to toLocaleString. */
  format?: (value: number) => string;
  /** When provided, a × button in the header calls this. */
  onRemove?: (() => void) | undefined;
};

/**
 * Single-metric display: big number with optional label.
 * Expects the query to return exactly one row with one metric.
 */
export function KpiCard({
  title,
  spec,
  label,
  format = (v) => v.toLocaleString(),
  onRemove,
}: KpiCardProps): JSX.Element {
  const { data, isLoading, error } = useQueryResult(spec);

  const metricAlias = spec.metrics[0]?.alias ?? 'value';
  const raw = data?.rows[0]?.[metricAlias];
  const value = typeof raw === 'number' ? raw : Number(raw);

  return (
    <WidgetContainer title={title} isLoading={isLoading} error={error} onRemove={onRemove}>
      <div className="flex flex-col items-center justify-center h-full gap-1 p-4">
        {data ? (
          <>
            <span
              className="text-3xl font-bold tabular-nums"
              style={{ color: 'var(--color-fg)' }}
            >
              {Number.isFinite(value) ? format(value) : '—'}
            </span>
            {label && (
              <span
                className="text-xs"
                style={{ color: 'var(--color-muted)' }}
              >
                {label}
              </span>
            )}
          </>
        ) : (
          <span
            className="text-sm"
            style={{ color: 'var(--color-muted)' }}
          >
            No data
          </span>
        )}
      </div>
    </WidgetContainer>
  );
}
