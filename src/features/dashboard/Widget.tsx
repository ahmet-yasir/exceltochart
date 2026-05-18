import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WidgetConfig } from '@/types/widget';
import type { Aggregation, FilterExpression } from '@/types/query';
import { aggregationLabelKey, buildSpec } from '@/engine/widget-spec';
import { KpiCard } from '@/widgets/KpiCard';
import { BarChartWidget } from '@/widgets/BarChart';
import { LineChartWidget } from '@/widgets/LineChart';
import { PieChartWidget } from '@/widgets/PieChart';
import { CompareTableWidget } from '@/widgets/CompareTableWidget';
import { WidgetSettingsModal } from '@/features/query-builder/WidgetSettingsModal';
import { useWidgetsStore } from '@/store/widgets-store';
import { useDatasetStore } from '@/store/dataset-store';
import { isDateType } from '@/features/filters/column-types';
import { DEFAULT_DATE_BUCKET } from '@/engine/widget-spec';

type WidgetProps = {
  widget: WidgetConfig;
  filters: FilterExpression[];
  onRemove: (id: string) => void;
};

/**
 * Dispatch component: renders the right widget implementation for
 * a `WidgetConfig` and wires remove + settings handlers into its title bar.
 */
export function Widget({ widget, filters, onRemove }: WidgetProps): JSX.Element {
  const { t } = useTranslation();
  const groupByColumnSqlType = useDatasetStore((s) => {
    if (!widget.groupBy) return undefined;
    const cols = s.datasets.get(widget.datasetId)?.columns;
    return cols?.find((c) => c.name === widget.groupBy)?.sqlType;
  });
  const valueGroupings = useDatasetStore(
    (s) => s.datasets.get(widget.datasetId)?.valueGroupings,
  );
  const spec = useMemo(
    () => buildSpec(widget, filters, groupByColumnSqlType, valueGroupings),
    [widget, filters, groupByColumnSqlType, valueGroupings],
  );
  const updateWidget = useWidgetsStore((s) => s.updateWidget);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const handleRemove = useMemo(
    () => (): void => onRemove(widget.id),
    [widget.id, onRemove],
  );
  const handleSettings = (): void => setSettingsOpen(true);
  const handleSave = (patch: Partial<WidgetConfig>): void => {
    void updateWidget(widget.id, patch);
  };

  // Build series name map from metric aliases → column labels. Prefers the
  // user-edited `label` when present, otherwise falls back to the localized
  // `${agg} ${col}` template (re-runs on locale switch via the `t` dep).
  const seriesNames = useMemo(() => {
    const defaultLabel = (m: {
      aggregation: Aggregation;
      column: string;
      label?: string;
    }): string =>
      m.label?.trim() ||
      `${t(aggregationLabelKey(m.aggregation))} ${m.column}`;
    const map: Record<string, string> = { metric: defaultLabel(widget.metric) };
    widget.extraMetrics?.forEach((em, i) => {
      map[`metric_${i + 1}`] = defaultLabel(em);
    });
    return map;
  }, [widget.metric, widget.extraMetrics, t]);

  // Effective date bucket — only relevant when the X axis is a DATE column.
  const effectiveBucket =
    groupByColumnSqlType && isDateType(groupByColumnSqlType)
      ? (widget.dateBucket ?? DEFAULT_DATE_BUCKET)
      : undefined;

  const inner = ((): JSX.Element => {
    const options = widget.chartOptions;
    const note = widget.note;

    if (widget.kind === 'kpi') {
      return (
        <KpiCard
          title={widget.title}
          spec={spec}
          onRemove={handleRemove}
          onSettings={handleSettings}
          note={note}
        />
      );
    }
    if (widget.kind === 'bar') {
      return (
        <BarChartWidget
          widgetId={widget.id}
          title={widget.title}
          spec={spec}
          onRemove={handleRemove}
          onSettings={handleSettings}
          options={options}
          note={note}
          seriesNames={seriesNames}
          dateBucket={effectiveBucket}
          breakdownBy={widget.breakdownBy}
          breakdownLimit={widget.breakdownLimit}
          primaryLimit={widget.limit}
        />
      );
    }
    if (widget.kind === 'line') {
      return (
        <LineChartWidget
          widgetId={widget.id}
          title={widget.title}
          spec={spec}
          onRemove={handleRemove}
          onSettings={handleSettings}
          options={options}
          note={note}
          seriesNames={seriesNames}
          dateBucket={effectiveBucket}
          breakdownBy={widget.breakdownBy}
          breakdownLimit={widget.breakdownLimit}
          primaryLimit={widget.limit}
        />
      );
    }
    if (widget.kind === 'compare-table') {
      return (
        <CompareTableWidget
          widgetId={widget.id}
          title={widget.title}
          spec={spec}
          {...(widget.limit ? { limit: widget.limit } : {})}
          onRemove={handleRemove}
          onSettings={handleSettings}
          note={note}
        />
      );
    }
    return (
      <PieChartWidget
        widgetId={widget.id}
        title={widget.title}
        spec={spec}
        onRemove={handleRemove}
        onSettings={handleSettings}
        options={options}
        note={note}
        dateBucket={effectiveBucket}
      />
    );
  })();

  return (
    <>
      {inner}
      {settingsOpen && (
        <WidgetSettingsModal
          widget={widget}
          onSave={handleSave}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </>
  );
}
