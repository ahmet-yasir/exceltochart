import { useMemo } from 'react';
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
  categoryXAxis,
  computeRotation,
  formatAxisLabel,
  formatBucketedDate,
  formatNumber,
  paletteColors,
  valueYAxis,
  getXNameGap,
  getYNameGap,
} from './chart-axis-config';
import { WidgetContainer } from './WidgetContainer';
import { ReloadButton } from './ReloadButton';
import { pivotCompareRows } from '@/features/compare/pivot';
import { CompareEmptyHint } from '@/features/compare/CompareEmptyHint';

type LineChartWidgetProps = {
  /** Widget id, used by the chart-registry for whole-dashboard PDF export. */
  widgetId: string;
  title: string;
  spec: QuerySpec;
  onRemove?: (() => void) | undefined;
  onSettings?: (() => void) | undefined;
  options?: ChartOptions | undefined;
  note?: string | undefined;
  seriesNames?: Record<string, string>;
  /** When the X axis is a bucketed date column, this is the bucket. */
  dateBucket?: DateBucket | undefined;
};

/**
 * Line chart. Uses the first groupBy column as X-axis
 * and renders one line per metric.
 */
export function LineChartWidget({
  widgetId,
  title,
  spec,
  onRemove,
  onSettings,
  options,
  note,
  seriesNames,
  dateBucket,
}: LineChartWidgetProps): JSX.Element {
  const { data, isLoading, error, reload } = useQueryResult(spec);
  const theme = useUiStore((s) => s.theme);
  const categoryKey = spec.groupBy[0] ?? '';
  const compareInfo = useMemo(() => {
    const meta = data?.compareMeta;
    if (!meta || !data) return null;
    const metricAlias = spec.metrics[0]?.alias ?? 'metric';
    const pivot = pivotCompareRows(data.rows, categoryKey, metricAlias);
    return { meta, hasA: pivot.hasA, hasB: pivot.hasB };
  }, [data, categoryKey, spec.metrics]);

  const option = useMemo<EChartsCoreOption | null>(() => {
    if (!data || data.rows.length === 0) return null;

    const compare = data.compareMeta;
    const metricAlias = spec.metrics[0]?.alias ?? 'metric';
    const compareData = compare
      ? pivotCompareRows(data.rows, categoryKey, metricAlias)
      : null;

    const rawCategories = compareData
      ? compareData.categories
      : data.rows.map((r) => r[categoryKey] ?? '');
    const formattedCategories = dateBucket
      ? rawCategories.map((v) => formatBucketedDate(v, dateBucket))
      : rawCategories.map(formatAxisLabel);
    const showLegend = options?.showLegend !== false;
    const showXAxisLabels = options?.showXAxisLabels !== false;
    const showYAxisLabels = options?.showYAxisLabels !== false;
    const smooth = options?.smooth !== false;
    const rotate = computeRotation(rawCategories.length, options?.xAxisRotation);
    const titleFontSize = options?.axisTitleFontSize ?? DEFAULT_AXIS_FONT_SIZE;
    const colors = [...paletteColors(options?.colorPalette)];
    const tickColor = axisLabelColor(theme);

    const xTitle = options?.xAxisTitle;
    const yTitle = options?.yAxisTitle;

    // only needs to cover what extends past them: the axis title (at nameGap
    // below the axis line) and the legend at bottom:0.
    const xLabelH = showXAxisLabels ? (rotate > 0 ? 52 : 18) : 0;
    const xNameGap = getXNameGap(rotate, titleFontSize, showXAxisLabels);
    const LEGEND_H = 24;
    const TITLE_H = Math.max(14, titleFontSize * 1.2);
    const GAP = 8;
    const bottom = xTitle
      ? Math.max(
          GAP,
          xNameGap + TITLE_H + (showLegend ? LEGEND_H + GAP * 2 : GAP) - xLabelH + 18,
        )
      : showLegend
        ? LEGEND_H + GAP
        : GAP;

    // We no longer need a massive static left margin. Just enough so the
    // title (which is `getYNameGap` from the axis line) isn't cut off when
    // tick labels are very short.
    const left = yTitle ? getYNameGap(titleFontSize, showYAxisLabels) - 22 : 8;

    return {
      color: colors,
      tooltip: { trigger: 'axis', valueFormatter: formatNumber },
      legend: {
        bottom: 0,
        show: showLegend,
        textStyle: { color: tickColor, fontSize: DEFAULT_AXIS_FONT_SIZE },
      },
      grid: { left, right: 16, top: 16, bottom, containLabel: true },
      xAxis: categoryXAxis(theme, rawCategories, {
        rotation: rotate,
        showLabels: showXAxisLabels,
        name: xTitle,
        titleFontSize,
        formattedCategories,
      }),
      yAxis: valueYAxis(theme, {
        showLabels: showYAxisLabels,
        name: yTitle,
        titleFontSize,
      }),
      series: compareData && compare
        ? [
            {
              name: compare.labelA,
              type: 'line' as const,
              data: compareData.seriesA,
              smooth,
            },
            {
              name: compare.labelB,
              type: 'line' as const,
              data: compareData.seriesB,
              smooth,
            },
          ]
        : spec.metrics.map((m) => ({
            name: seriesNames?.[m.alias] ?? m.alias,
            type: 'line' as const,
            data: data.rows.map((r) => r[m.alias] ?? 0),
            smooth,
          })),
    };
  }, [data, categoryKey, spec.metrics, theme, options, seriesNames, dateBucket]);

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
        <div ref={chartRef} className="w-full h-full" />
        {compareInfo && (
          <CompareEmptyHint
            hasA={compareInfo.hasA}
            hasB={compareInfo.hasB}
            labelA={compareInfo.meta.labelA}
            labelB={compareInfo.meta.labelB}
          />
        )}
      </div>
    </WidgetContainer>
  );
}
