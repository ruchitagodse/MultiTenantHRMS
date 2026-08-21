type LeaveRequestPaginationProps = {
  page: number;
  totalPages: number;
  pageSize: number;
  total: number;
  disabled?: boolean;
  onPageSizeChange: (value: number) => void;
  onPageChange: (value: number) => void;
};

export function LeaveRequestPagination({
  page,
  totalPages,
  pageSize,
  total,
  disabled = false,
  onPageSizeChange,
  onPageChange
}: LeaveRequestPaginationProps) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 text-sm text-[color:var(--text-muted)]">
      <label className="flex items-center gap-2">
        <span>Rows per page</span>
        <select value={pageSize} disabled={disabled} onChange={(event) => onPageSizeChange(Number(event.target.value))} className="control-input !w-20 !py-2" aria-label="Rows per page">
          <option value={10}>10</option>
          <option value={25}>25</option>
          <option value={50}>50</option>
        </select>
      </label>
      <span className="whitespace-nowrap">Page {page} of {totalPages}</span>
      <button type="button" onClick={() => onPageChange(Math.max(1, page - 1))} disabled={disabled || page <= 1} className="btn-secondary !px-3 !py-2">Previous</button>
      <button type="button" onClick={() => onPageChange(Math.min(totalPages, page + 1))} disabled={disabled || page >= totalPages || total === 0} className="btn-secondary !px-3 !py-2">Next</button>
    </div>
  );
}
