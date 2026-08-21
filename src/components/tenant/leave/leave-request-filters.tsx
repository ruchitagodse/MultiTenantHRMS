type LeaveFilters = {
  search: string;
  status: '' | 'pending' | 'approved' | 'declined' | 'cancelled';
  leaveType: string;
};

type LeaveRequestFiltersProps = {
  filters: LeaveFilters;
  leaveTypeOptions: string[];
  sort: 'createdAt' | 'startDate' | 'status';
  sortDirection: 'asc' | 'desc';
  disabled?: boolean;
  onSearchChange: (value: string) => void;
  onStatusChange: (value: LeaveFilters['status']) => void;
  onLeaveTypeChange: (value: string) => void;
  onSortChange: (value: LeaveRequestFiltersProps['sort']) => void;
  onSortDirectionChange: (value: LeaveRequestFiltersProps['sortDirection']) => void;
  onApply: () => void;
  onReset: () => void;
};

export function LeaveRequestFilters({
  filters,
  leaveTypeOptions,
  sort,
  sortDirection,
  disabled = false,
  onSearchChange,
  onStatusChange,
  onLeaveTypeChange,
  onSortChange,
  onSortDirectionChange,
  onApply,
  onReset
}: LeaveRequestFiltersProps) {
  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3">
        <label className="grid gap-1">
          <span className="sr-only">Search employees, email, or leave type</span>
          <input value={filters.search} disabled={disabled} onChange={(event) => onSearchChange(event.target.value)} className="control-input" placeholder="Search employees, email, or leave type" />
        </label>
        <label className="grid gap-1">
          <span className="sr-only">Filter by status</span>
          <select value={filters.status} disabled={disabled} onChange={(event) => onStatusChange(event.target.value as LeaveFilters['status'])} className="control-input">
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="declined">Declined</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </label>
        <label className="grid gap-1">
          <span className="sr-only">Filter by leave type</span>
          <select value={filters.leaveType} disabled={disabled} onChange={(event) => onLeaveTypeChange(event.target.value)} className="control-input">
            <option value="">All leave types</option>
            {leaveTypeOptions.map((leaveType) => <option key={leaveType} value={leaveType}>{leaveType}</option>)}
          </select>
        </label>
        <select value={sort} disabled={disabled} onChange={(event) => onSortChange(event.target.value as LeaveRequestFiltersProps['sort'])} className="control-input" aria-label="Sort leave requests">
          <option value="createdAt">Sort by applied date</option>
          <option value="startDate">Sort by start date</option>
          <option value="status">Sort by status</option>
        </select>
        <select value={sortDirection} disabled={disabled} onChange={(event) => onSortDirectionChange(event.target.value as LeaveRequestFiltersProps['sortDirection'])} className="control-input" aria-label="Sort direction">
          <option value="desc">Newest first</option>
          <option value="asc">Oldest first</option>
        </select>
      </div>
      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" disabled={disabled} onClick={onApply} className="btn-primary">Apply filters</button>
        <button type="button" disabled={disabled} onClick={onReset} className="btn-secondary">Reset</button>
      </div>
    </div>
  );
}
