import { useTranslation } from 'react-i18next';
import type { QuerySpec } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { summarizeCompareKpi } from '@/features/compare/pivot';
import { WidgetContainer } from './WidgetContainer';
import { ReloadButton } from './ReloadButton';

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
 *
 * Compare mode (D-020): renders period A's value as the headline plus
 * a delta line ("Δ +200 · +25% vs Mart 2024"). Up/down arrow + green/red
 * coloring follows the delta sign; magnitude only suppresses % when
 * period B is zero.
 */
export function KpiCard({
  title,
  spec,
  format = (v) => v.toLocaleString(),
  onRemove,
  onSettings,
  note,
}: KpiCardProps): JSX.Element {
  const { t } = useTranslation();
  const { data, isLoading, error, reload } = useQueryResult(spec);
  const metricAlias = spec.metrics[0]?.alias ?? 'value';
  const compare = data?.compareMeta;

  const compareSummary = compare
    ? summarizeCompareKpi(data!.rows, metricAlias)
    : null;

  const raw = data?.rows[0]?.[metricAlias];
  const fallbackValue = typeof raw === 'number' ? raw : Number(raw);

  const headline = compareSummary
    ? compareSummary.valueA
    : Number.isFinite(fallbackValue)
      ? fallbackValue
      : null;

  const deltaColor =
    compareSummary?.delta == null
      ? 'var(--color-muted)'
      : compareSummary.delta > 0
        ? 'var(--color-success, #16a34a)'
        : compareSummary.delta < 0
          ? 'var(--color-danger)'
          : 'var(--color-muted)';
  const arrow =
    compareSummary?.delta == null
      ? ''
      : compareSummary.delta > 0
        ? '▲'
        : compareSummary.delta < 0
          ? '▼'
          : '·';

  return (
    <WidgetContainer
      title={title}
      isLoading={isLoading}
      error={error}
      onRemove={onRemove}
      onSettings={onSettings}
      note={note}
      titleBarExtra={<ReloadButton onReload={reload} disabled={isLoading} />}
    >
      <div className="flex flex-col items-center justify-center h-full gap-1 p-4">
        {data ? (
          <>
            <span
              className="text-3xl font-bold tabular-nums"
              style={{ color: 'var(--color-fg)' }}
            >
              {headline != null && Number.isFinite(headline)
                ? format(headline)
                : '—'}
            </span>
            {compare && compareSummary && (
              <div className="flex flex-col items-center gap-0.5 mt-1">
                <span
                  className="text-sm font-semibold tabular-nums"
                  style={{ color: deltaColor }}
                >
                  {arrow}{' '}
                  {compareSummary.delta == null
                    ? '—'
                    : `${compareSummary.delta >= 0 ? '+' : ''}${format(
                        compareSummary.delta,
                      )}`}
                  {compareSummary.percent != null &&
                    `  ·  ${compareSummary.percent >= 0 ? '+' : ''}${(
                      compareSummary.percent * 100
                    ).toFixed(1)}%`}
                </span>
                <span
                  className="text-[10px]"
                  style={{ color: 'var(--color-muted)' }}
                >
                  {compare.labelA} vs {compare.labelB}
                </span>
              </div>
            )}
          </>
        ) : (
          <span
            className="text-sm"
            style={{ color: 'var(--color-muted)' }}
          >
            {t('common.noData')}
          </span>
        )}
      </div>
    </WidgetContainer>
  );
}
