'use client';

type AttendancePaginationProps = {
  start: number;
  end: number;
  total: number;
  page: number;
  totalPages: number;
  pageSize: number;
  pending: boolean;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
};

export function AttendancePagination({
  start,
  end,
  total,
  page,
  totalPages,
  pageSize,
  pending,
  onPageChange,
  onPageSizeChange
}: AttendancePaginationProps) {
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[color:var(--text-muted)]">
      <span>Showing {start}-{end} of {total}</span>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-2">
          <span>Rows per page</span>
          <select
            aria-label="Rows per page"
            value={pageSize}
            disabled={pending}
            onChange={(event) => {
              onPageSizeChange(Number(event.target.value));
            }}
            className="control-input !w-auto !py-2"
          >
            {[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <span>Page {page} of {totalPages}</span>
        <button type="button" className="btn-secondary !px-4 !py-2" disabled={pending || page <= 1} onClick={() => { onPageChange(page - 1); }}>
          Previous
        </button>
        <button type="button" className="btn-secondary !px-4 !py-2" disabled={pending || page >= totalPages} onClick={() => { onPageChange(page + 1); }}>
          Next
        </button>
      </div>
    </div>
  );
}
