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
  getYAxisLeftMargin,
} from './chart-axis-config';
import { WidgetContainer } from './WidgetContainer';
import { ReloadButton } from './ReloadButton';
import { pivotCompareRows, truncatePivot } from '@/features/compare/pivot';
import { CompareEmptyHint } from '@/features/compare/CompareEmptyHint';
import { pivotBreakdownRows } from '@/features/breakdown/pivot';

type BarChartWidgetProps = {
  /** Widget id, used by the chart-registry for whole-dashboard PDF export. */
  widgetId: string;
  title: string;
  spec: QuerySpec;
  onRemove?: (() => void) | undefined;
  onSettings?: (() => void) | undefined;
  options?: ChartOptions | undefined;
  note?: string | undefined;
  /** Series display names (aliases → labels). */
  seriesNames?: Record<string, string>;
  /** When the X axis is a bucketed date column, this is the bucket. */
  dateBucket?: DateBucket | undefined;
  /**
   * "Seri kırılımı" — when set, the chart pivots rows so each distinct
   * value of this column becomes its own colored series instead of an
   * extra metric column. Mutually exclusive with `extraMetrics`; the
   * spec builder enforces the exclusivity.
   */
  breakdownBy?: string | undefined;
  /** Top-N series cap when `breakdownBy` is set. Defaults to 8. */
  breakdownLimit?: number | undefined;
  /**
   * User-chosen primary-axis row cap. Forwarded straight from
   * `widget.limit`. In breakdown mode the SQL LIMIT is bumped to a
   * safety cap (so a single primary's series isn't sliced mid-pivot),
   * so the user's row choice is applied client-side on the pivot.
   * `0` / `undefined` means "no cap".
   */
  primaryLimit?: number | undefined;
};

/**
 * Vertical bar chart. Uses the first groupBy column as category axis
 * and renders one series per metric (grouped when multi-metric).
 */
export function BarChartWidget({
  widgetId,
  title,
  spec,
  onRemove,
  onSettings,
  options,
  note,
  seriesNames,
  dateBucket,
  breakdownBy,
  breakdownLimit,
  primaryLimit,
}: BarChartWidgetProps): JSX.Element {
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
    // Compare-mode SQL deliberately skips LIMIT (would chop period B),
    // so the user-chosen row cap from spec.limit is applied client-side
    // after pivot. `spec.limit` is undefined when the user picks
    // "Limitsiz" → truncatePivot becomes a no-op.
    const compareData = compare
      ? truncatePivot(
          pivotCompareRows(data.rows, categoryKey, metricAlias),
          spec.limit ?? 0,
        )
      : null;
    // Breakdown is forbidden in compare mode (the __period__ column
    // would collide with the second groupBy dimension). The spec
    // builder disables it server-side; here we just gate the pivot.
    const breakdownData =
      breakdownBy && !compareData
        ? pivotBreakdownRows(data.rows, categoryKey, breakdownBy, metricAlias, {
            preserveCategoryOrder: !!dateBucket,
            breakdownLimit: breakdownLimit ?? 8,
            // `widget.limit === 0` is the "Limitsiz" sentinel — map to
            // Infinity so the pivot doesn't truncate. Anything else
            // (including undefined) falls through to no-cap so the
            // pivot acts as a transparent passthrough.
            primaryLimit:
              primaryLimit === 0 || primaryLimit == null
                ? Infinity
                : primaryLimit,
          })
        : null;

    const rawCategories = compareData
      ? compareData.categories
      : breakdownData
        ? breakdownData.categories
        : data.rows.map((r) => r[categoryKey] ?? '');
    const formattedCategories = dateBucket
      ? rawCategories.map((v) => formatBucketedDate(v, dateBucket))
      : rawCategories.map(formatAxisLabel);
    const showLegend = options?.showLegend !== false;
    const showXAxisLabels = options?.showXAxisLabels !== false;
    const showYAxisLabels = options?.showYAxisLabels !== false;
    const showBarLabels = options?.showBarLabels === true;
    const rotate = computeRotation(rawCategories.length, options?.xAxisRotation);
    const titleFontSize = options?.axisTitleFontSize ?? DEFAULT_AXIS_FONT_SIZE;
    const colors = [...paletteColors(options?.colorPalette)];
    const tickColor = axisLabelColor(theme);

    const xTitle = options?.xAxisTitle;
    const yTitle = options?.yAxisTitle;
    const xAxis = categoryXAxis(theme, rawCategories, {
      rotation: rotate,
      showLabels: showXAxisLabels,
      name: xTitle,
      titleFontSize,
      formattedCategories,
    });
    const yAxis = valueYAxis(theme, {
      showLabels: showYAxisLabels,
      name: yTitle,
      titleFontSize,
    });

    // only needs to cover what extends past them: the axis title (at nameGap
    // below the axis line) and the legend at bottom:0. Toggling each piece
    // off reclaims its space; toggling on allocates exactly what it needs.
    //
    // Legend is rendered as `type: 'plain'` so every series shows at once
    // (item: PNG indirildiğinde tüm lejant maddeleri çıksın). Plain mode
    // wraps to multiple rows when series outgrow the widget width — we
    // size grid.bottom for the worst case so wrapped rows never overlap
    // the axis title. Estimate: ~4 chips per row at typical widget widths.
    const seriesCount = compareData
      ? 2
      : breakdownData
        ? breakdownData.series.length
        : spec.metrics.length;
    const legendRows = showLegend ? Math.max(1, Math.ceil(seriesCount / 4)) : 0;
    const xLabelH = showXAxisLabels ? (rotate > 0 ? 64 : 18) : 0;
    const xNameGap = getXNameGap(rotate, titleFontSize, showXAxisLabels);
    const LEGEND_ROW_H = 22;
    const LEGEND_H = legendRows * LEGEND_ROW_H + (legendRows > 0 ? 8 : 0);
    const TITLE_H = Math.max(14, titleFontSize * 1.2);
    const GAP = 8;
    const bottom = xTitle
      ? Math.max(
          GAP,
          xNameGap + TITLE_H + (showLegend ? LEGEND_H + GAP * 2 : GAP) - xLabelH + 9,
        )
      : showLegend
        ? LEGEND_H + GAP
        : GAP;

    // The rotated Y-axis name sits at `grid.left - nameGap`. Paired
    // with `getYNameGap = getYAxisLeftMargin / 2`, the title anchor
    // lands at the horizontal centre of the left margin instead of
    // hugging the widget's left edge.
    const left = yTitle ? getYAxisLeftMargin(titleFontSize, showYAxisLabels): 8;

    return {
      color: colors,
      tooltip: {
        trigger: 'axis',
        valueFormatter: formatNumber,
      },
      legend: {
        bottom: 0,
        show: showLegend,
        // `type: 'plain'` so every series is visible without pagination
        // — scroll mode only painted the first page, leaving the rest
        // missing from PNG exports. Wrapping is contained by the
        // legendRows-aware grid.bottom calculated above.
        type: 'plain',
        textStyle: { color: tickColor, fontSize: DEFAULT_AXIS_FONT_SIZE },
      },
      grid: { left, right: 16, top: 16, bottom, containLabel: true },
      xAxis,
      yAxis,
      series: compareData && compare
        ? [
            {
              name: compare.labelA,
              type: 'bar' as const,
              data: compareData.seriesA,
              label: showBarLabels
                ? {
                    show: true,
                    position: 'top',
                    fontSize: Math.max(9, DEFAULT_AXIS_FONT_SIZE - 1),
                    formatter: (p: { value: unknown }) => formatNumber(p.value),
                  }
                : { show: false },
            },
            {
              name: compare.labelB,
              type: 'bar' as const,
              data: compareData.seriesB,
              label: showBarLabels
                ? {
                    show: true,
                    position: 'top',
                    fontSize: Math.max(9, DEFAULT_AXIS_FONT_SIZE - 1),
                    formatter: (p: { value: unknown }) => formatNumber(p.value),
                  }
                : { show: false },
            },
          ]
        : breakdownData
          ? breakdownData.series.map((s) => ({
              name: s.name,
              type: 'bar' as const,
              data: s.data,
              label: showBarLabels
                ? {
                    show: true,
                    position: 'top',
                    fontSize: Math.max(9, DEFAULT_AXIS_FONT_SIZE - 1),
                    formatter: (p: { value: unknown }) => formatNumber(p.value),
                  }
                : { show: false },
            }))
          : spec.metrics.map((m) => ({
              name: seriesNames?.[m.alias] ?? m.alias,
              type: 'bar' as const,
              data: data.rows.map((r) => r[m.alias] ?? 0),
              label: showBarLabels
                ? {
                    show: true,
                    position: 'top',
                    fontSize: Math.max(9, DEFAULT_AXIS_FONT_SIZE - 1),
                    formatter: (p: { value: unknown }) => formatNumber(p.value),
                  }
                : { show: false },
            })),
    };
  }, [data, categoryKey, spec.metrics, spec.limit, theme, options, seriesNames, dateBucket, breakdownBy, breakdownLimit, primaryLimit]);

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
