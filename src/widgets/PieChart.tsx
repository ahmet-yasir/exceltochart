import { useCallback, useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import type { QuerySpec } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { useEChartsInstance, type EChartsClickParams } from '@/hooks/useEChartsInstance';
import { useDatasetStore } from '@/store/dataset-store';
import { WidgetContainer } from './WidgetContainer';

type PieChartWidgetProps = {
  title: string;
  spec: QuerySpec;
  onRemove?: (() => void) | undefined;
};

/**
 * Pie / donut chart. Uses the first groupBy column as label
 * and the first metric as value.
 */
export function PieChartWidget({
  title,
  spec,
  onRemove,
}: PieChartWidgetProps): JSX.Element {
  const { data, isLoading, error } = useQueryResult(spec);
  const addFilter = useDatasetStore((s) => s.addFilter);
  const labelKey = spec.groupBy[0] ?? '';

  const handleClick = useCallback(
    (params: EChartsClickParams) => {
      if (!labelKey || !params.name) return;
      addFilter({
        column: labelKey,
        operator: 'eq',
        value: params.name,
        source: 'drilldown',
      });
    },
    [labelKey, addFilter],
  );

  const option = useMemo<EChartsCoreOption | null>(() => {
    if (!data || data.rows.length === 0) return null;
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
  }, [data, labelKey, spec.metrics]);

  const { chartRef } = useEChartsInstance(option, handleClick);

  return (
    <WidgetContainer title={title} isLoading={isLoading} error={error} onRemove={onRemove}>
      <div ref={chartRef} className="w-full h-full min-h-[200px]" />
    </WidgetContainer>
  );
}
