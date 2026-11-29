import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import EmptyState from '../common/EmptyState';
import LoadingState from '../common/LoadingState';
import Pagination from '../common/Pagination';

export default function DataTable({
  columns,
  rows,
  rowKey = (row, idx) => row.id ?? row.customer_id ?? idx,
  loading = false,
  emptyTitle = 'No records available',
  emptyDescription,
  sortBy,
  sortOrder = 'asc',
  onSort,
  page = 1,
  pageSize = 10,
  totalItems,
  onPageChange,
  onRowClick,
}) {
  if (loading) {
    return <LoadingState message="Loading table records..." />;
  }

  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((col) => {
                const isSorted = sortBy === col.key;
                return (
                  <th key={col.key}>
                    {col.sortable && onSort ? (
                      <button
                        type="button"
                        className="sortable-th"
                        onClick={() => onSort(col.key)}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortOrder === 'asc' ? (
                            <ArrowUp size={13} />
                          ) : (
                            <ArrowDown size={13} />
                          )
                        ) : (
                          <ArrowUpDown size={13} style={{ opacity: 0.5 }} />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr
                key={rowKey(row, idx)}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                style={onRowClick ? { cursor: 'pointer' } : undefined}
              >
                {columns.map((col) => (
                  <td key={col.key}>
                    {col.render ? col.render(row) : row[col.key] ?? '—'}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {onPageChange && typeof totalItems === 'number' && (
        <Pagination
          page={page}
          pageSize={pageSize}
          totalItems={totalItems}
          onPageChange={onPageChange}
        />
      )}
    </div>
  );
}
