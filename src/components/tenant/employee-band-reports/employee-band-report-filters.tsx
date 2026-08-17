import type {
  ActiveTab,
  DepartmentOption,
  EmployeeBandOption,
  EmployeeStatus,
  Filters,
  OfficeOption
} from './employee-band-report-types';

const EMPLOYEE_STATUS_OPTIONS: Array<{ value: EmployeeStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'onboarding', label: 'Onboarding' },
  { value: 'inactive', label: 'Inactive' },
  { value: 'resigned', label: 'Resigned' },
  { value: 'terminated', label: 'Terminated' },
  { value: 'absconding', label: 'Absconding' }
];

export function EmployeeBandReportFilters({
  activeTab,
  filters,
  bandOptions,
  departmentOptions,
  officeOptions,
  pending,
  onChange,
  onApply,
  onReset
}: {
  activeTab: ActiveTab;
  filters: Filters;
  bandOptions: EmployeeBandOption[];
  departmentOptions: DepartmentOption[];
  officeOptions: OfficeOption[];
  pending: boolean;
  onChange: (filters: Filters) => void;
  onApply: () => void;
  onReset: () => void;
}) {
  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <div className="border-b border-[color:var(--border)] pb-6">
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {activeTab !== 'headcount' ? (
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Search
            <input value={filters.search} onChange={(event) => setFilter('search', event.target.value)} className="control-input" placeholder="Employee, code, email" />
          </label>
        ) : null}
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          Band
          <select value={filters.bandId} onChange={(event) => setFilter('bandId', event.target.value)} className="control-input">
            <option value="">All bands</option>
            {bandOptions.map((band) => <option key={band.id} value={band.id}>{band.code} - {band.name}</option>)}
          </select>
        </label>
        <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
          Band status
          <select value={filters.status} onChange={(event) => setFilter('status', event.target.value as Filters['status'])} className="control-input">
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
        </label>
        {activeTab !== 'headcount' ? (
          <>
            {activeTab === 'employees' ? (
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Assignment
                <select value={filters.assignment} onChange={(event) => { setFilter('assignment', event.target.value as Filters['assignment']); }} className="control-input">
                  <option value="">All employees</option>
                  <option value="assigned">Assigned to a band</option>
                  <option value="unassigned">Unassigned</option>
                </select>
              </label>
            ) : null}
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Department
              <select value={filters.departmentId} onChange={(event) => setFilter('departmentId', event.target.value)} className="control-input">
                <option value="">All departments</option>
                {departmentOptions.map((department) => <option key={department.id} value={department.id}>{department.name}{department.status === 'archived' ? ' (Archived)' : ''}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Office
              <select value={filters.officeId} onChange={(event) => setFilter('officeId', event.target.value)} className="control-input">
                <option value="">All offices</option>
                {officeOptions.map((office) => <option key={office.id} value={office.id}>{office.name}{office.status === 'archived' ? ' (Archived)' : ''}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Employee status
              <select value={filters.employeeStatus} onChange={(event) => setFilter('employeeStatus', event.target.value as EmployeeStatus)} className="control-input">
                <option value="">All statuses</option>
                {EMPLOYEE_STATUS_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
            </label>
          </>
        ) : null}
        {activeTab === 'movements' ? (
          <>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              From date
              <input type="date" value={filters.fromDate} onChange={(event) => setFilter('fromDate', event.target.value)} className="control-input" />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              To date
              <input type="date" value={filters.toDate} onChange={(event) => setFilter('toDate', event.target.value)} className="control-input" />
            </label>
          </>
        ) : null}
      </div>
      {activeTab !== 'headcount' ? (
        <label className="mt-4 flex items-center gap-2 text-sm text-[color:var(--text-muted)]">
          <input
            type="checkbox"
            checked={filters.includeArchived}
            onChange={(event) => setFilter('includeArchived', event.target.checked)}
            className="h-4 w-4"
          />
          Include archived employees, departments, and offices
        </label>
      ) : null}
      <div className="mt-5 flex flex-wrap justify-end gap-3">
        <button type="button" onClick={onReset} disabled={pending} className="btn-secondary">Reset</button>
        <button type="button" onClick={onApply} disabled={pending} className="btn-primary">{pending ? 'Loading...' : 'Apply filters'}</button>
      </div>
    </div>
  );
}
