import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import type { QuerySpec } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { useEChartsInstance } from '@/hooks/useEChartsInstance';
import { useUiStore } from '@/store/ui-store';
import { categoryXAxis, valueYAxis } from './chart-axis-config';
import { WidgetContainer } from './WidgetContainer';

type LineChartWidgetProps = {
  title: string;
  spec: QuerySpec;
  onRemove?: (() => void) | undefined;
};

/**
 * Line chart. Uses the first groupBy column as X-axis
 * and renders one line per metric.
 */
export function LineChartWidget({
  title,
  spec,
  onRemove,
}: LineChartWidgetProps): JSX.Element {
  const { data, isLoading, error } = useQueryResult(spec);
  const theme = useUiStore((s) => s.theme);
  const categoryKey = spec.groupBy[0] ?? '';
  // Drill-down click disabled (D-016) — re-enable by passing onClick to useEChartsInstance.

  const option = useMemo<EChartsCoreOption | null>(() => {
    if (!data || data.rows.length === 0) return null;
    const categories = data.rows.map((r) => String(r[categoryKey] ?? ''));

    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0 },
      grid: { left: 48, right: 16, top: 16, bottom: 56, containLabel: true },
      xAxis: categoryXAxis(theme, categories),
      yAxis: valueYAxis(theme),
      series: spec.metrics.map((m) => ({
        name: m.alias,
        type: 'line' as const,
        data: data.rows.map((r) => r[m.alias] ?? 0),
        smooth: true,
      })),
    };
  }, [data, categoryKey, spec.metrics, theme]);

  // Drill-down temporarily disabled (D-016). Pass `handleClick` to re-enable.
  const { chartRef } = useEChartsInstance(option);

  return (
    <WidgetContainer title={title} isLoading={isLoading} error={error} onRemove={onRemove} expandable>
      <div ref={chartRef} className="w-full h-full min-h-[200px]" />
    </WidgetContainer>
  );
}
