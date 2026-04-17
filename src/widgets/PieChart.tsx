import { useMemo } from 'react';
import type { EChartsCoreOption } from 'echarts/core';
import type { QuerySpec } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { useEChartsInstance } from '@/hooks/useEChartsInstance';
import { useUiStore } from '@/store/ui-store';
import { axisLabelColor } from './chart-axis-config';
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
  const theme = useUiStore((s) => s.theme);
  const labelKey = spec.groupBy[0] ?? '';
  // Drill-down click disabled (D-016) — re-enable by passing onClick to useEChartsInstance.

  const option = useMemo<EChartsCoreOption | null>(() => {
    if (!data || data.rows.length === 0) return null;
    const metricKey = spec.metrics[0]?.alias ?? '';
    const textColor = axisLabelColor(theme);

    return {
      tooltip: { trigger: 'item' },
      legend: { bottom: 0, textStyle: { color: textColor } },
      series: [
        {
          type: 'pie' as const,
          radius: ['40%', '70%'],
          center: ['50%', '40%'],
          label: {
            show: true,
            formatter: '{b}: {d}%',
            color: textColor,
            fontSize: 11,
          },
          emphasis: { label: { show: true, fontWeight: 'bold' } },
          data: data.rows.map((r) => ({
            name: String(r[labelKey] ?? ''),
            value: r[metricKey] ?? 0,
          })),
        },
      ],
    };
  }, [data, labelKey, spec.metrics, theme]);

  // Drill-down temporarily disabled (D-016). Pass `handleClick` to re-enable.
  const { chartRef } = useEChartsInstance(option);

  return (
    <WidgetContainer title={title} isLoading={isLoading} error={error} onRemove={onRemove} expandable>
      <div ref={chartRef} className="w-full h-full min-h-[200px]" />
    </WidgetContainer>
  );
}
