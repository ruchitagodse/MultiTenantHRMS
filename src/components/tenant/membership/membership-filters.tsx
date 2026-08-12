import type { Membership } from './membership-types';

type MembershipFiltersProps = {
  search: string;
  statusFilter: 'active' | 'no_access' | Membership['status'];
  onSearchChange: (value: string) => void;
  onStatusChange: (value: 'all' | 'no_access' | Membership['status']) => void;
};

export function MembershipFilters({
  search,
  statusFilter,
  onSearchChange,
  onStatusChange
}: MembershipFiltersProps) {
  return (
    <div className="mb-5 grid gap-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-3 md:grid-cols-[minmax(0,1fr)_12rem]">
      <label className="sr-only" htmlFor="user-access-search">Search users</label>
      <input
        id="user-access-search"
        value={search}
        onChange={(event) => {
          onSearchChange(event.target.value);
        }}
        className="control-input"
        placeholder="Search by name, email, or employee"
      />
      <label className="sr-only" htmlFor="user-access-status">Filter by status</label>
      <select
        id="user-access-status"
        value={statusFilter}
        onChange={(event) => {
          onStatusChange(event.target.value as typeof statusFilter);
        }}
        className="control-input"
      >
        <option value="all">All statuses</option>
        <option value="active">Active</option>
        <option value="disabled">Disabled</option>
        <option value="invited">Invited</option>
        <option value="archived">Archived</option>
        <option value="no_access">No access</option>
      </select>
    </div>
  );
}
