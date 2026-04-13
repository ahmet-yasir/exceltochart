import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import type { QuerySpec } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { useEChartsInstance } from '@/hooks/useEChartsInstance';
import { WidgetContainer } from './WidgetContainer';

type BarChartWidgetProps = {
  title: string;
  spec: QuerySpec;
};

/**
 * Vertical bar chart. Uses the first groupBy column as category axis
 * and renders one series per metric.
 */
export function BarChartWidget({
  title,
  spec,
}: BarChartWidgetProps): JSX.Element {
  const { data, isLoading, error } = useQueryResult(spec);

  const option = useMemo<EChartsCoreOption | null>(() => {
    if (!data || data.rows.length === 0) return null;
    const categoryKey = spec.groupBy[0] ?? '';
    const categories = data.rows.map((r) => String(r[categoryKey] ?? ''));

    return {
      tooltip: { trigger: 'axis' },
      legend: { bottom: 0 },
      grid: { left: 48, right: 16, top: 16, bottom: 40, containLabel: true },
      xAxis: { type: 'category', data: categories },
      yAxis: { type: 'value' },
      series: spec.metrics.map((m) => ({
        name: m.alias,
        type: 'bar' as const,
        data: data.rows.map((r) => r[m.alias] ?? 0),
      })),
    };
  }, [data, spec.groupBy, spec.metrics]);

  const { chartRef } = useEChartsInstance(option);

  return (
    <WidgetContainer title={title} isLoading={isLoading} error={error}>
      <div ref={chartRef} className="w-full h-full min-h-[200px]" />
    </WidgetContainer>
  );
}
