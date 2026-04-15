import { useMemo } from 'react';
import type { WidgetConfig } from '@/types/widget';
import type { FilterExpression } from '@/types/query';
import { buildSpec } from '@/engine/widget-spec';
import { KpiCard } from '@/widgets/KpiCard';
import { BarChartWidget } from '@/widgets/BarChart';
import { LineChartWidget } from '@/widgets/LineChart';
import { PieChartWidget } from '@/widgets/PieChart';
import { AGGREGATION_LABELS } from '@/engine/widget-spec';

type WidgetProps = {
  widget: WidgetConfig;
  filters: FilterExpression[];
  onRemove: (id: string) => void;
};

/**
 * Dispatch component: renders the right widget implementation for
 * a `WidgetConfig` and wires a remove handler into its title bar.
 */
export function Widget({ widget, filters, onRemove }: WidgetProps): JSX.Element {
  const spec = useMemo(() => buildSpec(widget, filters), [widget, filters]);
  const handleRemove = useMemo(
    () => (): void => onRemove(widget.id),
    [widget.id, onRemove],
  );

  if (widget.kind === 'kpi') {
    return (
      <KpiCard
        title={widget.title}
        spec={spec}
        label={`${AGGREGATION_LABELS[widget.metric.aggregation]} of ${widget.metric.column}`}
        onRemove={handleRemove}
      />
    );
  }
  if (widget.kind === 'bar') {
    return <BarChartWidget title={widget.title} spec={spec} onRemove={handleRemove} />;
  }
  if (widget.kind === 'line') {
    return <LineChartWidget title={widget.title} spec={spec} onRemove={handleRemove} />;
  }
  return <PieChartWidget title={widget.title} spec={spec} onRemove={handleRemove} />;
}
