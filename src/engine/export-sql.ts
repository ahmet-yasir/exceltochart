/**
 * Pure SQL builder for the Excel export RPC.
 *
 * Produces a `SELECT … FROM source [WHERE …]` projecting every column the
 * caller passes in, in order. Columns with a value transform get the
 * transform's CASE expression so mapped labels (e.g. "Istanbul" instead of
 * "ist") land in the exported sheet. WHERE clauses share the worker's
 * filter-condition shape via `buildCondition`, so an export reflects what
 * the user is currently looking at on the dashboard.
 */
import type { ColumnTransform, FilterExpression } from '@/types/query';
import { buildTransformExpr } from '@/engine/value-transforms';
import { escId, buildCondition } from '@/engine/sql-utils';

export type ExportSqlInput = {
  source: string;
  columns: string[];
  filters: FilterExpression[];
  transforms?: Record<string, ColumnTransform>;
};

export type ExportCountSqlInput = Omit<ExportSqlInput, 'columns'>;

function transformedColExpr(
  col: string,
  transforms: Record<string, ColumnTransform> | undefined,
): string {
  const t = transforms?.[col];
  return t ? buildTransformExpr(t) : escId(col);
}

/**
 * Build the projection query for an export. Empty `columns` falls back to
 * `SELECT *` (used as a defensive default; the worker always passes the
 * dataset's column list).
 */
export function buildExportSql(args: ExportSqlInput): string {
  const { source, columns, filters, transforms } = args;
  const selectParts =
    columns.length === 0
      ? ['*']
      : columns.map((c) => {
          const t = transforms?.[c];
          return t ? `${buildTransformExpr(t)} AS ${escId(c)}` : escId(c);
        });
  const parts = [`SELECT ${selectParts.join(', ')}`, `FROM ${escId(source)}`];
  if (filters.length > 0) {
    const conds = filters.map((f) =>
      buildCondition(f, (col) => transformedColExpr(col, transforms)),
    );
    parts.push('WHERE ' + conds.join(' AND '));
  }
  return parts.join(' ');
}

/**
 * Build a cheap row-count query whose WHERE shape exactly matches
 * `buildExportSql`. Used to gate exports above the size cap before paying
 * the cost of materializing rows + serializing XLSX.
 */
export function buildExportCountSql(args: ExportCountSqlInput): string {
  const { source, filters, transforms } = args;
  const parts = [`SELECT COUNT(*)::BIGINT AS n`, `FROM ${escId(source)}`];
  if (filters.length > 0) {
    const conds = filters.map((f) =>
      buildCondition(f, (col) => transformedColExpr(col, transforms)),
    );
    parts.push('WHERE ' + conds.join(' AND '));
  }
  return parts.join(' ');
}
