import type { DatasetPreview } from '@/types/dataset';

/**
 * Non-virtualized preview table. Only renders the ≤ 100-row preview
 * slice owned by the worker; virtualization lands in Phase 3.
 */
export function BasicTable({
  preview,
}: {
  preview: DatasetPreview;
}): JSX.Element {
  return (
    <div
      className="w-full overflow-auto rounded-md"
      style={{ border: '1px solid var(--color-border)' }}
    >
      <div
        className="px-3 py-2 text-sm"
        style={{ color: 'var(--color-muted)' }}
      >
        <strong style={{ color: 'var(--color-fg)' }}>
          {preview.datasetId}
        </strong>{' '}
        — {preview.rowCount.toLocaleString()} rows · showing first{' '}
        {preview.rows.length}
      </div>
      <table className="w-full text-sm border-collapse">
        <thead style={{ background: 'var(--color-surface)' }}>
          <tr>
            {preview.columns.map((col) => (
              <th
                key={col.name}
                className="text-left px-3 py-2 font-medium whitespace-nowrap"
                style={{ borderTop: '1px solid var(--color-border)' }}
              >
                {col.name}
                <span
                  className="ml-2 text-xs"
                  style={{ color: 'var(--color-muted)' }}
                >
                  {col.sqlType}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {preview.rows.map((row, i) => (
            <tr
              key={i}
              style={{ borderTop: '1px solid var(--color-border)' }}
            >
              {preview.columns.map((col) => (
                <td
                  key={col.name}
                  className="px-3 py-1.5 font-mono whitespace-nowrap"
                >
                  {formatCell(row[col.name])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
