import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Aggregation } from '@/types/query';
import type { ColumnMeta } from '@/types/dataset';
import type { WidgetConfig, WidgetKind } from '@/types/widget';
import {
  AGGREGATION_LABELS,
  aggregationsForColumn,
  DEFAULT_CHART_LIMIT,
} from '@/engine/widget-spec';

type QueryBuilderModalProps = {
  open: boolean;
  onClose: () => void;
  datasetId: string;
  columns: ColumnMeta[];
  onAdd: (cfg: WidgetConfig) => void;
};

const KIND_OPTIONS: { value: WidgetKind; label: string }[] = [
  { value: 'kpi', label: 'KPI' },
  { value: 'bar', label: 'Bar' },
  { value: 'line', label: 'Line' },
  { value: 'pie', label: 'Pie' },
];

function defaultTitle(
  kind: WidgetKind,
  metricColumn: string,
  aggregation: Aggregation,
  groupBy: string | undefined,
): string {
  const aggLabel = AGGREGATION_LABELS[aggregation];
  if (kind === 'kpi') return `${aggLabel} of ${metricColumn}`;
  return groupBy
    ? `${aggLabel} of ${metricColumn} by ${groupBy}`
    : `${aggLabel} of ${metricColumn}`;
}

function genId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

/**
 * No-code widget builder: pick a kind, a group column (for charts),
 * a metric column, and an aggregation. Produces a WidgetConfig that
 * the caller persists via `useWidgetsStore.addWidget`.
 */
export function QueryBuilderModal({
  open,
  onClose,
  datasetId,
  columns,
  onAdd,
}: QueryBuilderModalProps): JSX.Element | null {
  const [kind, setKind] = useState<WidgetKind>('bar');
  const [groupBy, setGroupBy] = useState<string>(columns[0]?.name ?? '');
  const [metricColumn, setMetricColumn] = useState<string>(
    columns[1]?.name ?? columns[0]?.name ?? '',
  );
  const [aggregation, setAggregation] = useState<Aggregation>('count');
  const [limit, setLimit] = useState<number>(DEFAULT_CHART_LIMIT);
  const [title, setTitle] = useState<string>('');
  const [titleTouched, setTitleTouched] = useState(false);

  // Reset local state when modal opens.
  useEffect(() => {
    if (!open) return;
    const firstCol = columns[0]?.name ?? '';
    const secondCol = columns[1]?.name ?? firstCol;
    setKind('bar');
    setGroupBy(firstCol);
    setMetricColumn(secondCol);
    setAggregation('count');
    setLimit(DEFAULT_CHART_LIMIT);
    setTitleTouched(false);
  }, [open, columns]);

  // Close on ESC.
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [open, onClose]);

  const metricCol = columns.find((c) => c.name === metricColumn);
  const availableAggs = useMemo(
    () => aggregationsForColumn(metricCol),
    [metricCol],
  );

  // Keep aggregation valid when the metric column type changes.
  useEffect(() => {
    if (!availableAggs.includes(aggregation)) {
      setAggregation(availableAggs[0] ?? 'count');
    }
  }, [availableAggs, aggregation]);

  // Auto-fill the title unless the user has edited it.
  const suggestedTitle = defaultTitle(
    kind,
    metricColumn,
    aggregation,
    kind === 'kpi' ? undefined : groupBy,
  );
  const effectiveTitle = titleTouched ? title : suggestedTitle;

  const canSubmit =
    metricColumn.length > 0 && (kind === 'kpi' || groupBy.length > 0);

  const handleSubmit = (): void => {
    if (!canSubmit) return;
    const base: WidgetConfig =
      kind === 'kpi'
        ? {
            id: genId('kpi'),
            datasetId,
            kind: 'kpi',
            title: effectiveTitle,
            metric: { column: metricColumn, aggregation },
          }
        : {
            id: genId(kind),
            datasetId,
            kind,
            title: effectiveTitle,
            groupBy,
            metric: { column: metricColumn, aggregation },
            limit,
          };
    onAdd(base);
    onClose();
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center p-4"
      style={{ background: 'rgba(0, 0, 0, 0.4)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Add widget"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-lg shadow-lg flex flex-col gap-4 p-5"
        style={{
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          color: 'var(--color-fg)',
        }}
      >
        <header className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Add widget</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-sm opacity-70 hover:opacity-100"
            style={{ color: 'var(--color-muted)' }}
          >
            ×
          </button>
        </header>

        {/* Widget kind */}
        <div>
          <label className="block text-xs mb-1" style={{ color: 'var(--color-muted)' }}>
            Widget type
          </label>
          <div className="flex gap-1">
            {KIND_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setKind(opt.value)}
                className="flex-1 text-xs px-2 py-1 rounded"
                style={{
                  background:
                    kind === opt.value ? 'var(--color-accent)' : 'transparent',
                  color:
                    kind === opt.value ? 'white' : 'var(--color-fg)',
                  border: '1px solid var(--color-border)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Group-by column — charts only */}
        {kind !== 'kpi' && (
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--color-muted)' }}>
              Group by
            </label>
            <select
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value)}
              className="w-full text-xs p-1 rounded"
              style={{ border: '1px solid var(--color-border)', background: 'var(--color-bg)' }}
            >
              {columns.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name} ({c.sqlType})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Metric column */}
        <div>
          <label className="block text-xs mb-1" style={{ color: 'var(--color-muted)' }}>
            Metric column
          </label>
          <select
            value={metricColumn}
            onChange={(e) => setMetricColumn(e.target.value)}
            className="w-full text-xs p-1 rounded"
            style={{ border: '1px solid var(--color-border)', background: 'var(--color-bg)' }}
          >
            {columns.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name} ({c.sqlType})
              </option>
            ))}
          </select>
        </div>

        {/* Aggregation */}
        <div>
          <label className="block text-xs mb-1" style={{ color: 'var(--color-muted)' }}>
            Aggregation
          </label>
          <select
            value={aggregation}
            onChange={(e) => setAggregation(e.target.value as Aggregation)}
            className="w-full text-xs p-1 rounded"
            style={{ border: '1px solid var(--color-border)', background: 'var(--color-bg)' }}
          >
            {availableAggs.map((a) => (
              <option key={a} value={a}>
                {AGGREGATION_LABELS[a]}
              </option>
            ))}
          </select>
          {availableAggs.length === 2 && (
            <p className="text-[10px] mt-1" style={{ color: 'var(--color-muted)' }}>
              Numeric aggregations (sum / avg / min / max / median) require a
              numeric metric column.
            </p>
          )}
        </div>

        {/* Limit — charts only */}
        {kind !== 'kpi' && (
          <div>
            <label className="block text-xs mb-1" style={{ color: 'var(--color-muted)' }}>
              Row limit
            </label>
            <input
              type="number"
              min={1}
              max={500}
              value={limit}
              onChange={(e) => setLimit(Math.max(1, Number(e.target.value) || 1))}
              className="w-full text-xs p-1 rounded"
              style={{ border: '1px solid var(--color-border)', background: 'var(--color-bg)' }}
            />
          </div>
        )}

        {/* Title */}
        <div>
          <label className="block text-xs mb-1" style={{ color: 'var(--color-muted)' }}>
            Title
          </label>
          <input
            type="text"
            value={effectiveTitle}
            onChange={(e) => {
              setTitle(e.target.value);
              setTitleTouched(true);
            }}
            className="w-full text-xs p-1 rounded"
            style={{ border: '1px solid var(--color-border)', background: 'var(--color-bg)' }}
          />
        </div>

        <div className="flex gap-2 justify-end">
          <button
            type="button"
            onClick={onClose}
            className="text-xs px-3 py-1 rounded"
            style={{ color: 'var(--color-muted)' }}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canSubmit}
            className="text-xs px-3 py-1 rounded text-white disabled:opacity-50"
            style={{ background: 'var(--color-accent)' }}
          >
            Add widget
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
