import { useMemo, useState, type ReactNode } from 'react';
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getPaginationRowModel,
  flexRender,
  createColumnHelper,
  type SortingState,
} from '@tanstack/react-table';
import type { QuerySpec, QueryResultRow } from '@/types/query';
import { useQueryResult } from '@/hooks/useQueryResult';
import { useDatasetStore } from '@/store/dataset-store';
import { WidgetContainer } from './WidgetContainer';

type DataTableProps = {
  title: string;
  spec: QuerySpec;
};

const PAGE_SIZE = 100;
const columnHelper = createColumnHelper<QueryResultRow>();

const pad = (n: number): string => (n < 10 ? '0' + n : String(n));

/** Format a value stored in a DATE/TIMESTAMP column as DD.MM.YYYY (+ HH:mm for timestamps). */
function formatDateLike(val: unknown, sqlType: string): string {
  if (val == null) return '—';
  const isTimestamp = sqlType.toUpperCase().startsWith('TIMESTAMP');
  let date: Date;
  if (val instanceof Date) {
    date = val;
  } else if (typeof val === 'number' && Number.isFinite(val)) {
    date = new Date(val);
  } else if (typeof val === 'bigint') {
    date = new Date(Number(val));
  } else {
    return String(val);
  }
  if (Number.isNaN(date.getTime())) return String(val);
  const d = `${pad(date.getUTCDate())}.${pad(date.getUTCMonth() + 1)}.${date.getUTCFullYear()}`;
  if (!isTimestamp) return d;
  return `${d} ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}`;
}

function isDateType(sqlType: string): boolean {
  const upper = sqlType.toUpperCase();
  return upper === 'DATE' || upper.startsWith('TIMESTAMP');
}

/**
 * Paginated data table powered by TanStack Table.
 * 100 rows per page, no page-size selector.
 */
export function DataTable({ title, spec }: DataTableProps): JSX.Element {
  const { data, isLoading, error } = useQueryResult(spec);
  const [sorting, setSorting] = useState<SortingState>([]);

  // DATE/TIMESTAMP columns come back from DuckDB as epoch-ms numbers;
  // look up SQL types so we can format them as dates instead of big numbers.
  const datasetColumns = useDatasetStore(
    (s) => s.datasets.get(spec.source)?.columns,
  );

  const columnTypes = useMemo(() => {
    if (!datasetColumns) return null;
    const map = new Map<string, string>();
    for (const c of datasetColumns) map.set(c.name, c.sqlType);
    return map;
  }, [datasetColumns]);

  const columns = useMemo(() => {
    if (!data || data.rows.length === 0) return [];
    const keys = Object.keys(data.rows[0]!);
    return keys.map((key) => {
      const sqlType = columnTypes?.get(key) ?? '';
      const dateCol = isDateType(sqlType);
      return columnHelper.accessor((row) => row[key], {
        id: key,
        header: key,
        cell: (info) => {
          const val = info.getValue();
          if (dateCol) return formatDateLike(val, sqlType);
          if (val == null) return '—';
          if (typeof val === 'number') return val.toLocaleString();
          return String(val);
        },
      });
    });
  }, [data, columnTypes]);

  const table = useReactTable({
    data: data?.rows ?? [],
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageIndex: 0, pageSize: PAGE_SIZE } },
  });

  const rows = table.getRowModel().rows;
  const pageIndex = table.getState().pagination.pageIndex;
  const pageCount = table.getPageCount();
  const total = data?.rows.length ?? 0;
  const firstRow = total === 0 ? 0 : pageIndex * PAGE_SIZE + 1;
  const lastRow = Math.min(total, (pageIndex + 1) * PAGE_SIZE);

  return (
    <WidgetContainer title={title} isLoading={isLoading} error={error} draggable={false}>
      <div className="flex flex-col h-full">
        <div className="flex-1 min-h-0 overflow-auto">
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
              {rows.map((row) => (
                <tr key={row.id} className="border-b">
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
              ))}
            </tbody>
          </table>
          {total === 0 && !isLoading && (
            <div
              className="flex items-center justify-center p-4 text-sm"
              style={{ color: 'var(--color-muted)' }}
            >
              No rows
            </div>
          )}
        </div>

        {total > 0 && (
          <nav
            className="flex items-center justify-between px-3 py-2 text-xs border-t shrink-0"
            style={{
              background: 'var(--color-surface)',
              borderColor: 'var(--color-border)',
              color: 'var(--color-muted)',
            }}
            aria-label="Pagination"
          >
            <span>
              {firstRow.toLocaleString()}–{lastRow.toLocaleString()} of{' '}
              {total.toLocaleString()}
            </span>
            <div className="flex items-center gap-1">
              <PagerButton
                onClick={() => table.setPageIndex(0)}
                disabled={!table.getCanPreviousPage()}
                label="First page"
              >
                «
              </PagerButton>
              <PagerButton
                onClick={() => table.previousPage()}
                disabled={!table.getCanPreviousPage()}
                label="Previous page"
              >
                ‹
              </PagerButton>
              <span className="px-2" style={{ color: 'var(--color-fg)' }}>
                {pageIndex + 1} / {Math.max(1, pageCount)}
              </span>
              <PagerButton
                onClick={() => table.nextPage()}
                disabled={!table.getCanNextPage()}
                label="Next page"
              >
                ›
              </PagerButton>
              <PagerButton
                onClick={() => table.setPageIndex(pageCount - 1)}
                disabled={!table.getCanNextPage()}
                label="Last page"
              >
                »
              </PagerButton>
            </div>
          </nav>
        )}
      </div>
    </WidgetContainer>
  );
}

type PagerButtonProps = {
  onClick: () => void;
  disabled: boolean;
  label: string;
  children: ReactNode;
};

function PagerButton({
  onClick,
  disabled,
  label,
  children,
}: PagerButtonProps): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="px-2 py-0.5 rounded disabled:opacity-40 disabled:cursor-not-allowed"
      style={{
        border: '1px solid var(--color-border)',
        background: 'var(--color-bg)',
        color: 'var(--color-fg)',
      }}
    >
      {children}
    </button>
  );
}
