import { useMemo, useRef } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  createColumnHelper,
  type SortingState,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useState } from 'react';
import type { QuerySpec, QueryResultRow } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { WidgetContainer } from './WidgetContainer';

type DataTableProps = {
  title: string;
  spec: QuerySpec;
};

const ROW_HEIGHT = 32;
const columnHelper = createColumnHelper<QueryResultRow>();

/**
 * Virtualized data table powered by TanStack Table + TanStack Virtual.
 * Column sorting built-in. Renders only visible rows for performance.
 */
export function DataTable({ title, spec }: DataTableProps): JSX.Element {
  const { data, isLoading, error } = useQueryResult(spec);
  const [sorting, setSorting] = useState<SortingState>([]);
  const parentRef = useRef<HTMLDivElement | null>(null);

  const columns = useMemo(() => {
    if (!data || data.rows.length === 0) return [];
    const keys = Object.keys(data.rows[0]!);
    return keys.map((key) =>
      columnHelper.accessor((row) => row[key], {
        id: key,
        header: key,
        cell: (info) => {
          const val = info.getValue();
          if (val == null) return '—';
          if (typeof val === 'number') return val.toLocaleString();
          return String(val);
        },
      }),
    );
  }, [data]);

  const table = useReactTable({
    data: data?.rows ?? [],
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const { rows } = table.getRowModel();

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 20,
  });

  return (
    <WidgetContainer title={title} isLoading={isLoading} error={error}>
      <div ref={parentRef} className="overflow-auto h-full">
        <table
          className="w-full text-sm border-collapse"
          style={{ color: 'var(--color-fg)' }}
        >
          <thead className="sticky top-0 z-10">
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((header) => (
                  <th
                    key={header.id}
                    className="px-3 py-1 text-left text-xs font-medium cursor-pointer select-none whitespace-nowrap border-b"
                    style={{
                      background: 'var(--color-surface)',
                      borderColor: 'var(--color-border)',
                      color: 'var(--color-muted)',
                    }}
                    onClick={header.column.getToggleSortingHandler()}
                  >
                    {flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    )}
                    {{ asc: ' ↑', desc: ' ↓' }[
                      header.column.getIsSorted() as string
                    ] ?? ''}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {/* Spacer for virtual offset */}
            {virtualizer.getVirtualItems().length > 0 && (
              <tr>
                <td
                  style={{
                    height: virtualizer.getVirtualItems()[0]!.start,
                    padding: 0,
                  }}
                  colSpan={columns.length}
                />
              </tr>
            )}
            {virtualizer.getVirtualItems().map((vRow) => {
              const row = rows[vRow.index]!;
              return (
                <tr
                  key={row.id}
                  style={{ height: ROW_HEIGHT }}
                  className="border-b"
                >
                  {row.getVisibleCells().map((cell) => (
                    <td
                      key={cell.id}
                      className="px-3 py-1 whitespace-nowrap truncate max-w-[200px]"
                      style={{ borderColor: 'var(--color-border)' }}
                    >
                      {flexRender(
                        cell.column.columnDef.cell,
                        cell.getContext(),
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
            {/* Bottom spacer */}
            {virtualizer.getVirtualItems().length > 0 && (
              <tr>
                <td
                  style={{
                    height:
                      virtualizer.getTotalSize() -
                      (virtualizer.getVirtualItems().at(-1)?.end ?? 0),
                    padding: 0,
                  }}
                  colSpan={columns.length}
                />
              </tr>
            )}
          </tbody>
        </table>
        {data && data.rows.length === 0 && (
          <div
            className="flex items-center justify-center p-4 text-sm"
            style={{ color: 'var(--color-muted)' }}
          >
            No rows
          </div>
        )}
      </div>
    </WidgetContainer>
  );
}
