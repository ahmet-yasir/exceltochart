import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import type { QuerySpec } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { useEChartsInstance } from '@/hooks/useEChartsInstance';
import { WidgetContainer } from './WidgetContainer';

type PieChartWidgetProps = {
  title: string;
  spec: QuerySpec;
};

/**
 * Pie / donut chart. Uses the first groupBy column as label
 * and the first metric as value.
 */
export function PieChartWidget({
  title,
  spec,
}: PieChartWidgetProps): JSX.Element {
  const { data, isLoading, error } = useQueryResult(spec);

  const option = useMemo<EChartsCoreOption | null>(() => {
    if (!data || data.rows.length === 0) return null;
    const labelKey = spec.groupBy[0] ?? '';
    const metricKey = spec.metrics[0]?.alias ?? '';

    return {
      tooltip: { trigger: 'item' },
      legend: { bottom: 0 },
      series: [
        {
          type: 'pie' as const,
          radius: ['40%', '70%'],
          center: ['50%', '45%'],
          label: { show: false },
          emphasis: { label: { show: true, fontWeight: 'bold' } },
          data: data.rows.map((r) => ({
            name: String(r[labelKey] ?? ''),
            value: r[metricKey] ?? 0,
          })),
        },
      ],
    };
  }, [data, spec.groupBy, spec.metrics]);

  const { chartRef } = useEChartsInstance(option);

  return (
    <WidgetContainer title={title} isLoading={isLoading} error={error}>
      <div ref={chartRef} className="w-full h-full min-h-[200px]" />
    </WidgetContainer>
  );
}
