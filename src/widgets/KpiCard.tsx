import type { QuerySpec } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { WidgetContainer } from './WidgetContainer';

type KpiCardProps = {
  title: string;
  spec: QuerySpec;
  /** Format function for the metric value. Defaults to toLocaleString. */
  format?: (value: number) => string;
  /** When provided, a × button in the header calls this. */
  onRemove?: (() => void) | undefined;
  /** When provided, a gear button in the header calls this. */
  onSettings?: (() => void) | undefined;
  /** Optional note shown below the value. */
  note?: string | undefined;
};

/**
 * Single-metric display: big number with optional label.
 * Expects the query to return exactly one row with one metric.
 */
export function KpiCard({
  title,
  spec,
  format = (v) => v.toLocaleString(),
  onRemove,
  onSettings,
  note,
}: KpiCardProps): JSX.Element {
  const { data, isLoading, error } = useQueryResult(spec);

  const metricAlias = spec.metrics[0]?.alias ?? 'value';
  const raw = data?.rows[0]?.[metricAlias];
  const value = typeof raw === 'number' ? raw : Number(raw);

  return (
    <WidgetContainer
      title={title}
      isLoading={isLoading}
      error={error}
      onRemove={onRemove}
      onSettings={onSettings}
      note={note}
    >
      <div className="flex flex-col items-center justify-center h-full gap-1 p-4">
        {data ? (
          <>
            <span
              className="text-3xl font-bold tabular-nums"
              style={{ color: 'var(--color-fg)' }}
            >
              {Number.isFinite(value) ? format(value) : '—'}
            </span>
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
