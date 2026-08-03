'use client';

import Link from 'next/link';
import { useState, useTransition } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type EmployeeBandOption = {
  id: string;
  code: string;
  name: string;
  status: 'active' | 'archived';
};

type DepartmentOption = {
  id: string;
  name: string;
};

type OfficeOption = {
  id: string;
  name: string;
};

type ReportSummary = {
  totalBands: number;
  activeBands: number;
  assignedEmployees: number;
  unassignedEmployees: number;
  movementEvents: number;
};

type HeadcountRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  status: 'active' | 'archived';
  currentEmployeeCount: number;
  minSalary: number | null;
  maxSalary: number | null;
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  gradeCode: string | null;
  gradeName: string | null;
};

type EmployeeRow = {
  id: string;
  displayName: string;
  email: string;
  employeeCode: string | null;
  designation: string | null;
  employeeStatus: string;
  office: string | null;
  officeId: string | null;
  department: {
    id: string;
    name: string;
  } | null;
  employeeBand: {
    id: string;
    code: string;
    name: string;
    status: 'active' | 'archived';
  } | null;
};

type MovementRow = {
  id: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  reason: string | null;
  changedByMembershipId: string | null;
  employee: {
    id: string;
    displayName: string;
    employeeCode: string | null;
    email: string;
  };
  employeeBand: {
    id: string;
    code: string;
    name: string;
    status: 'active' | 'archived';
  };
  previousEmployeeBand: {
    id: string;
    code: string;
    name: string;
    status: 'active' | 'archived';
  } | null;
};

type Filters = {
  bandId: string;
  status: 'all' | 'active' | 'archived';
  departmentId: string;
  officeId: string;
  employeeStatus: string;
  fromDate: string;
  toDate: string;
  search: string;
};

type ActiveTab = 'headcount' | 'employees' | 'movements';

const DEFAULT_FILTERS: Filters = {
  bandId: '',
  status: 'all',
  departmentId: '',
  officeId: '',
  employeeStatus: '',
  fromDate: '',
  toDate: '',
  search: ''
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const toQueryString = (filters: Filters) => {
  const params = new URLSearchParams();

  if (filters.bandId) {
    params.set('bandId', filters.bandId);
  }
  if (filters.status && filters.status !== 'all') {
    params.set('status', filters.status);
  }
  if (filters.departmentId) {
    params.set('departmentId', filters.departmentId);
  }
  if (filters.officeId) {
    params.set('officeId', filters.officeId);
  }
  if (filters.employeeStatus) {
    params.set('employeeStatus', filters.employeeStatus);
  }
  if (filters.fromDate) {
    params.set('fromDate', filters.fromDate);
  }
  if (filters.toDate) {
    params.set('toDate', filters.toDate);
  }
  if (filters.search.trim()) {
    params.set('search', filters.search.trim());
  }

  const query = params.toString();
  return query ? `?${query}` : '';
};

const formatDate = (value: string | null) => {
  if (!value) {
    return 'Ongoing';
  }

  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(value));
};

const formatMoney = (value: number | null) => {
  if (value === null) {
    return 'Not set';
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0
  }).format(value);
};

const formatRange = (min: number | null, max: number | null, suffix = '') => {
  if (min === null && max === null) {
    return 'Not set';
  }

  const start = min === null ? '...' : `${min}${suffix}`;
  const end = max === null ? '...' : `${max}${suffix}`;
  return `${start} to ${end}`;
};

const employeeStatusLabel = (value: string) =>
  value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

export function EmployeeBandReportsWorkspace({
  initialSummary,
  initialHeadcount,
  initialEmployees,
  initialMovements,
  bandOptions,
  departmentOptions,
  officeOptions
}: {
  initialSummary: ReportSummary;
  initialHeadcount: HeadcountRow[];
  initialEmployees: EmployeeRow[];
  initialMovements: MovementRow[];
  bandOptions: EmployeeBandOption[];
  departmentOptions: DepartmentOption[];
  officeOptions: OfficeOption[];
}) {
  const [filters, setFilters] = useState<Filters>(DEFAULT_FILTERS);
  const [activeTab, setActiveTab] = useState<ActiveTab>('headcount');
  const [summary, setSummary] = useState(initialSummary);
  const [headcountRows, setHeadcountRows] = useState(initialHeadcount);
  const [employeeRows, setEmployeeRows] = useState(initialEmployees);
  const [movementRows, setMovementRows] = useState(initialMovements);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadReportData = (nextTab: ActiveTab, nextFilters: Filters) => {
    const query = toQueryString(nextFilters);
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        const summaryPromise = requestJson<{ summary: ReportSummary }>(
          `/api/tenant/reports/employee-bands/summary${query}`
        );

        if (nextTab === 'headcount') {
          const [summaryResponse, headcountResponse] = await Promise.all([
            summaryPromise,
            requestJson<{ headcount: HeadcountRow[] }>(
              `/api/tenant/reports/employee-bands/headcount${query}`
            )
          ]);
          setSummary(summaryResponse.summary);
          setHeadcountRows(headcountResponse.headcount);
        } else if (nextTab === 'employees') {
          const [summaryResponse, employeesResponse] = await Promise.all([
            summaryPromise,
            requestJson<{ employees: EmployeeRow[] }>(
              `/api/tenant/reports/employee-bands/employees${query}`
            )
          ]);
          setSummary(summaryResponse.summary);
          setEmployeeRows(employeesResponse.employees);
        } else {
          const [summaryResponse, movementsResponse] = await Promise.all([
            summaryPromise,
            requestJson<{ movements: MovementRow[] }>(
              `/api/tenant/reports/employee-bands/movements${query}`
            )
          ]);
          setSummary(summaryResponse.summary);
          setMovementRows(movementsResponse.movements);
        }

        setStatusMessage('Report refreshed.');
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load report');
      }
    });
  };

  const switchTab = (nextTab: ActiveTab) => {
    setActiveTab(nextTab);
    loadReportData(nextTab, filters);
  };

  const applyFilters = () => {
    loadReportData(activeTab, filters);
  };

  const resetFilters = () => {
    setFilters(DEFAULT_FILTERS);
    loadReportData(activeTab, DEFAULT_FILTERS);
  };

  return (
    <div className="space-y-6">
      <section className="border-b border-[color:var(--border-strong)]">
        <div className="flex flex-wrap gap-6">
          {([
            ['headcount', 'Headcount'],
            ['employees', 'Employees'],
            ['movements', 'Movement History']
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                switchTab(key);
              }}
              className={`border-b-2 px-1 pb-3 text-sm font-semibold transition ${
                activeTab === key
                  ? 'border-[color:var(--danger)] text-[color:var(--danger)]'
                  : 'border-transparent text-[color:var(--text-muted)] hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total bands"
          value={summary.totalBands}
          hint="Bands available in this reporting view."
          tone="brand"
        />
        <StatCard
          label="Assigned employees"
          value={summary.assignedEmployees}
          hint="Employees currently linked to a band."
          tone="success"
        />
        <StatCard
          label="Unassigned employees"
          value={summary.unassignedEmployees}
          hint="Employees with no current band assigned."
          tone="warning"
        />
        <StatCard
          label="Movement events"
          value={summary.movementEvents}
          hint="Band assignment changes in the current filter set."
          tone="neutral"
        />
      </div>

      <SectionCard
        title="Filters"
        description="Refine the report by band, employee attributes, and date range where relevant."
      >
        <div className="space-y-5">
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Search
              <input
                value={filters.search}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, search: event.target.value }));
                }}
                className="control-input"
                placeholder="Employee, code, email"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Band
              <select
                value={filters.bandId}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, bandId: event.target.value }));
                }}
                className="control-input"
              >
                <option value="">All bands</option>
                {bandOptions.map((band) => (
                  <option key={band.id} value={band.id}>
                    {band.code} - {band.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Band status
              <select
                value={filters.status}
                onChange={(event) => {
                  setFilters((current) => ({
                    ...current,
                    status: event.target.value as Filters['status']
                  }));
                }}
                className="control-input"
              >
                <option value="all">All</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Department
              <select
                value={filters.departmentId}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, departmentId: event.target.value }));
                }}
                className="control-input"
              >
                <option value="">All departments</option>
                {departmentOptions.map((department) => (
                  <option key={department.id} value={department.id}>
                    {department.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Office
              <select
                value={filters.officeId}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, officeId: event.target.value }));
                }}
                className="control-input"
              >
                <option value="">All offices</option>
                {officeOptions.map((office) => (
                  <option key={office.id} value={office.id}>
                    {office.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Employee status
              <select
                value={filters.employeeStatus}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, employeeStatus: event.target.value }));
                }}
                className="control-input"
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="onboarding">Onboarding</option>
                <option value="probation">Probation</option>
                <option value="inactive">Inactive</option>
                <option value="resigned">Resigned</option>
                <option value="terminated">Terminated</option>
                <option value="absconding">Absconding</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              From date
              <input
                type="date"
                value={filters.fromDate}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, fromDate: event.target.value }));
                }}
                className="control-input"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              To date
              <input
                type="date"
                value={filters.toDate}
                onChange={(event) => {
                  setFilters((current) => ({ ...current, toDate: event.target.value }));
                }}
                className="control-input"
              />
            </label>
          </div>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={resetFilters} className="btn-secondary">
              Reset
            </button>
            <button type="button" onClick={applyFilters} disabled={pending} className="btn-primary">
              {pending ? 'Loading...' : 'Apply filters'}
            </button>
          </div>
        </div>
      </SectionCard>

      {activeTab === 'headcount' ? (
        <SectionCard
          title="Headcount by band"
          description="Current employee counts by employee band."
        >
          <div className="table-shell overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Band</th>
                  <th className="px-4 py-3 text-left font-semibold">Description</th>
                  <th className="px-4 py-3 text-left font-semibold">Salary guidance</th>
                  <th className="px-4 py-3 text-left font-semibold">Experience</th>
                  <th className="px-4 py-3 text-left font-semibold">Grade</th>
                  <th className="px-4 py-3 text-left font-semibold">Employees</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {headcountRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-[color:var(--text-muted)]">
                      No employee-band headcount rows match the current filters.
                    </td>
                  </tr>
                ) : (
                  headcountRows.map((row) => (
                    <tr key={row.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4">
                        <div>
                          <p className="font-semibold text-slate-900">{row.code}</p>
                          <p className="text-[color:var(--text-muted)]">{row.name}</p>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {row.description ?? 'No description'}
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {formatMoney(row.minSalary)} to {formatMoney(row.maxSalary)}
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {formatRange(row.minExperienceYears, row.maxExperienceYears, ' yrs')}
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {[row.gradeCode, row.gradeName].filter(Boolean).join(' - ') || 'Not set'}
                      </td>
                      <td className="px-4 py-4 text-slate-900">{row.currentEmployeeCount}</td>
                      <td className="px-4 py-4">
                        <span
                          className={
                            row.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : null}

      {activeTab === 'employees' ? (
        <SectionCard
          title="Employees by band"
          description="Current employee assignments grouped through the employee-band lens."
        >
          <div className="table-shell overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Employee</th>
                  <th className="px-4 py-3 text-left font-semibold">Band</th>
                  <th className="px-4 py-3 text-left font-semibold">Department</th>
                  <th className="px-4 py-3 text-left font-semibold">Office</th>
                  <th className="px-4 py-3 text-left font-semibold">Job title</th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {employeeRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[color:var(--text-muted)]">
                      No employees match the current filters.
                    </td>
                  </tr>
                ) : (
                  employeeRows.map((row) => (
                    <tr key={row.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4">
                        <Link href={`/app/employees/${row.id}`} className="font-semibold text-slate-900 no-underline">
                          {row.displayName}
                        </Link>
                        <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                          {row.employeeCode ?? 'No code'} / {row.email}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        {row.employeeBand ? (
                          <div>
                            <p className="font-semibold text-slate-900">{row.employeeBand.code}</p>
                            <p className="text-[color:var(--text-muted)]">{row.employeeBand.name}</p>
                          </div>
                        ) : (
                          <span className="text-[color:var(--text-muted)]">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {row.department?.name ?? 'Not set'}
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {row.office ?? 'Not set'}
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {row.designation ?? 'Not set'}
                      </td>
                      <td className="px-4 py-4">
                        <span className="status-pill-neutral">{employeeStatusLabel(row.employeeStatus)}</span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : null}

      {activeTab === 'movements' ? (
        <SectionCard
          title="Band movement history"
          description="Historical assignment changes derived from employee-band assignment lineage."
        >
          <div className="table-shell overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr>
                  <th className="px-4 py-3 text-left font-semibold">Employee</th>
                  <th className="px-4 py-3 text-left font-semibold">Previous band</th>
                  <th className="px-4 py-3 text-left font-semibold">Current band</th>
                  <th className="px-4 py-3 text-left font-semibold">Effective dates</th>
                  <th className="px-4 py-3 text-left font-semibold">Reason</th>
                </tr>
              </thead>
              <tbody>
                {movementRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-[color:var(--text-muted)]">
                      No band movement rows match the current filters.
                    </td>
                  </tr>
                ) : (
                  movementRows.map((row) => (
                    <tr key={row.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-4">
                        <Link href={`/app/employees/${row.employee.id}`} className="font-semibold text-slate-900 no-underline">
                          {row.employee.displayName}
                        </Link>
                        <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                          {row.employee.employeeCode ?? 'No code'} / {row.employee.email}
                        </p>
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {row.previousEmployeeBand
                          ? `${row.previousEmployeeBand.code} - ${row.previousEmployeeBand.name}`
                          : 'Initial assignment'}
                      </td>
                      <td className="px-4 py-4">
                        <div>
                          <p className="font-semibold text-slate-900">{row.employeeBand.code}</p>
                          <p className="text-[color:var(--text-muted)]">{row.employeeBand.name}</p>
                        </div>
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {formatDate(row.effectiveFrom)} to {formatDate(row.effectiveTo)}
                      </td>
                      <td className="px-4 py-4 text-[color:var(--text-muted)]">
                        {row.reason ?? 'No reason recorded'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}
