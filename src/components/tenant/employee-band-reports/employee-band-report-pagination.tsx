import type { PaginationState } from './employee-band-report-types';

export const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

export function EmployeeBandReportPagination({
  pagination,
  pending,
  onPageChange,
  onPageSizeChange
}: {
  pagination: PaginationState;
  pending: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const total = pagination.total;
  const pageCount = pagination.totalPages;
  const currentPage = Math.min(pagination.page, pageCount);
  const start = total === 0 ? 0 : (currentPage - 1) * pagination.pageSize + 1;
  const end = Math.min(currentPage * pagination.pageSize, total);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--border)] px-4 py-3 text-sm text-[color:var(--text-muted)]">
      <p>Showing {start}-{end} of {total}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2">
          Rows per page
          <select
            value={pagination.pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            className="control-input w-auto"
            disabled={pending}
          >
            {PAGE_SIZE_OPTIONS.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <span>Page {currentPage} of {pageCount}</span>
        <button type="button" className="btn-secondary" disabled={pending || currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}>
          Previous
        </button>
        <button type="button" className="btn-secondary" disabled={pending || currentPage >= pageCount} onClick={() => onPageChange(currentPage + 1)}>
          Next
        </button>
      </div>
    </div>
  );
}
