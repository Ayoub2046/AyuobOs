import type { ReactNode } from 'react';
import EmptyState from './EmptyState';
import LoadingSkeleton from './LoadingSkeleton';

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  sortable?: boolean;
  className?: string;
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  loading?: boolean;
  error?: string | null;
  emptyTitle?: string;
  emptyMessage?: string;
  emptyIcon?: string;
  keyField?: keyof T;
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
}

export default function DataTable<T>({ columns, rows, loading, error, emptyTitle = 'No records', emptyMessage, emptyIcon, keyField = 'id' as keyof T, sortKey, sortDir = 'asc', onSort }: DataTableProps<T>) {
  if (loading) return <LoadingSkeleton rows={5} height={14} />;
  if (error) return <div className="alert alert-danger" role="alert">{error}</div>;
  if (rows.length === 0) return <EmptyState icon={emptyIcon} title={emptyTitle} message={emptyMessage} />;

  return (
    <div className="table-responsive">
      <table className="table table-ayuob table-hover align-middle mb-0">
        <thead>
          <tr>
            {columns.map((col) => (
              <th key={col.key} className={col.className} scope="col" aria-sort={sortKey === col.key ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}>
                {col.sortable && onSort ? (
                  <button type="button" className="btn btn-link p-0 text-muted-ayuob text-decoration-none fw-semibold" onClick={() => onSort(col.key)}>
                    {col.header} <i className={`bi ${sortKey === col.key ? (sortDir === 'asc' ? 'bi-caret-up-fill' : 'bi-caret-down-fill') : 'bi-arrow-down-up'}`} style={{ fontSize: '0.65rem' }} />
                  </button>
                ) : col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={String(row[keyField] ?? i)}>
              {columns.map((col) => (
                <td key={col.key} className={col.className}>
                  {col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
