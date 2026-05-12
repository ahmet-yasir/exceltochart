import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { EChartsCoreOption } from 'echarts/core';
import type { QuerySpec, DateBucket } from '@/types/query';
import type { ChartOptions } from '@/types/widget';
import { useQueryResult } from '@/hooks/useQueryResult';
import { useEChartsInstance } from '@/hooks/useEChartsInstance';
import { useUiStore } from '@/store/ui-store';
import { ChartExportButton } from '@/features/export/ChartExportButton';
import { useChartRegistration } from '@/features/export/chart-registry';
import {
  DEFAULT_AXIS_FONT_SIZE,
  axisLabelColor,
  formatAxisLabel,
  formatBucketedDate,
  formatNumber,
  paletteColors,
} from './chart-axis-config';
import { WidgetContainer } from './WidgetContainer';
import { ReloadButton } from './ReloadButton';

type PieChartWidgetProps = {
  /** Widget id, used by the chart-registry for whole-dashboard PDF export. */
  widgetId: string;
  title: string;
  spec: QuerySpec;
  onRemove?: (() => void) | undefined;
  onSettings?: (() => void) | undefined;
  options?: ChartOptions | undefined;
  note?: string | undefined;
  /** When the label column is a bucketed date column, this is the bucket. */
  dateBucket?: DateBucket | undefined;
};

/**
 * Build the per-segment label formatter. ECharts' built-in `{c}` token
 * doesn't honour locale grouping, so we substitute it ourselves with
 * `formatNumber` while leaving `{b}` (name) and `{d}` (percent) intact.
 */
function buildPieLabelFormatter(
  format: ChartOptions['pieLabelFormat'],
): (p: { name: string; value: number; percent: number }) => string {
  return (p) => {
    const value = formatNumber(p.value);
    const percent = `${p.percent.toFixed(1)}%`;
    switch (format) {
      case 'percent':
        return percent;
      case 'value':
        return value;
      case 'name':
        return p.name;
      case 'name-value':
        return `${p.name}: ${value}`;
      case 'name-percent':
        return `${p.name}: ${percent}`;
      case 'percent-value':
        return `${percent} (${value})`;
      case 'both':
      default:
        return `${p.name}: ${value} (${percent})`;
    }
  };
}

/**
 * Pie / donut chart. Uses the first groupBy column as label
 * and the first metric as value.
 */
export function PieChartWidget({
  widgetId,
  title,
  spec,
  onRemove,
  onSettings,
  options,
  note,
  dateBucket,
}: PieChartWidgetProps): JSX.Element {
  const { t } = useTranslation();
  const { data, isLoading, error, reload } = useQueryResult(spec);
  const theme = useUiStore((s) => s.theme);
  const labelKey = spec.groupBy[0] ?? '';
  const isCompare = !!data?.compareMeta;
  const showTotal = options?.pieShowTotal === true;
  const totalValue = useMemo<number | null>(() => {
    if (!showTotal || !data) return null;
    const metricKey = spec.metrics[0]?.alias ?? '';
    let sum = 0;
    let any = false;
    for (const r of data.rows) {
      const raw = r[metricKey];
      const n =
        typeof raw === 'number'
          ? raw
          : typeof raw === 'bigint'
            ? Number(raw)
            : Number(raw);
      if (Number.isFinite(n)) {
        sum += n;
        any = true;
      }
    }
    return any ? sum : null;
  }, [showTotal, data, spec.metrics]);
  // Date columns arrive as JS Date instances from DuckDB-WASM; calling
  // String() on them yields "Tue Jul 02 2024 …", which is the user-visible
  // garbage on pie segments. Reuse the same formatters bar/line use so the
  // segment names render as DD.MM.YYYY (or bucketed when dateBucket set).
  const formatLabel = (value: unknown): string =>
    dateBucket ? formatBucketedDate(value, dateBucket) : formatAxisLabel(value);

  const option = useMemo<EChartsCoreOption | null>(() => {
    if (!data || data.rows.length === 0) return null;
    const metricKey = spec.metrics[0]?.alias ?? '';
    const textColor = axisLabelColor(theme);

    const showLegend = options?.showLegend !== false;
    const donut = options?.donut !== false;
    const labelPosition = options?.pieLabelPosition ?? 'outside';
    const labelFormat = options?.pieLabelFormat ?? 'both';
    
    // Reduce pie size if labels are outside to prevent cropping/overlap
    const isOutside = labelPosition === 'outside';
    const radius = donut 
      ? (isOutside ? ['30%', '55%'] : ['40%', '70%'])
      : (isOutside ? [0, '55%'] : [0, '70%']);
    const colors = [...paletteColors(options?.colorPalette)];
    const labelFormatter = buildPieLabelFormatter(labelFormat);

    return {
      color: colors,
      tooltip: {
        trigger: 'item',
        formatter: (p: { name: string; value: number; percent: number }) =>
          `${p.name}: ${formatNumber(p.value)} (${p.percent.toFixed(1)}%)`,
      },
      legend: {
        bottom: 0,
        show: showLegend,
        textStyle: { color: textColor, fontSize: DEFAULT_AXIS_FONT_SIZE },
      },
      series: [
        {
          type: 'pie' as const,
          radius,
          center: ['50%', showLegend ? '42%' : '50%'],
          label: {
            show: true,
            position: labelPosition,
            formatter: labelFormatter,
            color: textColor,
            fontSize: DEFAULT_AXIS_FONT_SIZE,
          },
          labelLine: { show: labelPosition === 'outside' },
          emphasis: { label: { show: true, fontWeight: 'bold' } },
          data: data.rows.map((r) => ({
            name: formatLabel(r[labelKey]),
            value: r[metricKey] ?? 0,
          })),
        },
      ],
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, labelKey, spec.metrics, theme, options, dateBucket]);

  const { chartRef, getInstance } = useEChartsInstance(option);
  useChartRegistration(widgetId, title, getInstance);

  return (
    <WidgetContainer
      title={title}
      isLoading={isLoading}
      error={error}
      onRemove={onRemove}
      onSettings={onSettings}
      note={note}
      titleBarExtra={
        <div className="flex items-center gap-1.5">
          <ReloadButton onReload={reload} disabled={isLoading} />
          <ChartExportButton title={title} getInstance={getInstance} />
        </div>
      }
    >
      <div className="relative w-full h-full min-h-[200px]">
        {isCompare ? (
          <div
            className="absolute inset-0 flex items-center justify-center text-center text-xs px-4"
            style={{ color: 'var(--color-muted)' }}
            role="status"
          >
            {t('compare.pieUnsupported')}
          </div>
        ) : (
          <>
            <div ref={chartRef} className="w-full h-full" />
            {totalValue != null && (
              <div
                className="absolute top-1 left-2 text-[11px] px-2 py-0.5 rounded tabular-nums"
                style={{
                  background:
                    'color-mix(in srgb, var(--color-bg) 75%, transparent)',
                  color: 'var(--color-fg)',
                  border: '1px solid var(--color-border)',
                }}
                aria-label={t('widgetSettings.pieTotalAria')}
                title={t('widgetSettings.pieTotalLabel')}
              >
                {t('widgetSettings.pieTotalLabel')}: {formatNumber(totalValue)}
              </div>
            )}
          </>
        )}
      </div>
    </WidgetContainer>
  );
}
