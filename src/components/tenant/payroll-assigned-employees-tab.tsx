'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

type PayrollAssignmentOverview = {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string | null;
  departmentName: string | null;
  officeName: string | null;
  salaryStructureId: string;
  salaryStructureName: string;
  salaryStructureDescription: string | null;
  salaryStructureIsActive: boolean;
  salaryStructureComponentCount: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  monthlyGross: number;
  monthlyCtc: number | null;
  recurringValueCount: number;
  isActive: boolean;
  status: 'active' | 'upcoming' | 'historical';
  createdAt: string;
  updatedAt: string;
};

type PayrollAssignedEmployeesTabProps = {
  initialAssignments: PayrollAssignmentOverview[];
};

type AssignmentStatusFilter = 'all' | 'active' | 'upcoming' | 'historical';

const DEFAULT_STATUS_FILTER: AssignmentStatusFilter = 'all';

export function PayrollAssignedEmployeesTab({
  initialAssignments
}: PayrollAssignedEmployeesTabProps) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<AssignmentStatusFilter>(DEFAULT_STATUS_FILTER);

  const filteredAssignments = useMemo(() => {
    const term = search.trim().toLowerCase();

    return initialAssignments.filter((assignment) => {
      if (status !== 'all' && assignment.status !== status) {
        return false;
      }

      if (!term) {
        return true;
      }

      const haystack = [
        assignment.employeeName,
        assignment.employeeCode ?? '',
        assignment.departmentName ?? '',
        assignment.officeName ?? '',
        assignment.salaryStructureName,
        assignment.salaryStructureDescription ?? ''
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(term);
    });
  }, [initialAssignments, search, status]);

  const assignedEmployeeCount = useMemo(() => {
    return new Set(initialAssignments.map((assignment) => assignment.employeeId)).size;
  }, [initialAssignments]);

  const activeCount = initialAssignments.filter((assignment) => assignment.status === 'active').length;
  const recurringCount = initialAssignments.filter(
    (assignment) => assignment.recurringValueCount > 0
  ).length;

  const hasFilters = search.trim().length > 0 || status !== 'all';

  return (
    <div className="space-y-6">
      <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-white/90 p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="section-label">Employees assigned</p>
            <h3 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">
              Payroll assignment directory
            </h3>
            <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
              Use this tab to see which employees are assigned to which salary structure, and jump back to the
              employee payroll drawer when you need to change something.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="status-pill-brand">{initialAssignments.length} assignments</span>
            <span className="status-pill-neutral">{assignedEmployeeCount} employees</span>
            <span className="status-pill-neutral">{activeCount} active</span>
          </div>
        </div>
      </div>

      <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="section-label">Filters and KPI</p>
            <h4 className="mt-2 text-lg font-semibold text-slate-900">Track assignment coverage across the tenant</h4>
            <p className="mt-2 text-sm leading-7 text-[color:var(--text-muted)]">
              HR can search employees, separate active versus historical assignments, and quickly spot recurring-value
              assignments.
            </p>
          </div>
          {hasFilters ? (
            <button
              type="button"
              className="btn-secondary !rounded-full !px-4 !py-2"
              onClick={() => {
                setSearch('');
                setStatus('all');
              }}
            >
              Clear filters
            </button>
          ) : null}
        </div>

        <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Search
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
              className="control-input"
              placeholder="Search employee, code, structure, or department"
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Status
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as AssignmentStatusFilter);
              }}
              className="control-input"
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="upcoming">Upcoming</option>
              <option value="historical">Historical</option>
            </select>
          </label>
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Recurring assignments</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{recurringCount}</p>
          </div>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Total assignments</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{initialAssignments.length}</p>
          </div>
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Active</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{activeCount}</p>
          </div>
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Employees covered</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{assignedEmployeeCount}</p>
          </div>
          <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
            <p className="text-xs uppercase tracking-[0.18em] text-[color:var(--text-soft)]">Visible after filters</p>
            <p className="mt-2 text-2xl font-semibold text-slate-900">{filteredAssignments.length}</p>
          </div>
        </div>
      </div>

      <div className="rounded-[1.75rem] border border-[color:var(--border)] bg-white p-5 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="section-label">Assignment table</p>
            <h4 className="mt-2 text-lg font-semibold text-slate-900">Assigned payroll store</h4>
            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
              Each row shows one payroll assignment record and links back to the employee payroll tab.
            </p>
          </div>
          <span className="status-pill-neutral">{filteredAssignments.length} visible</span>
        </div>

        {filteredAssignments.length === 0 ? (
          <div className="rounded-[1.25rem] border border-dashed border-[color:var(--border)] bg-[color:var(--surface-muted)] p-6 text-sm text-[color:var(--text-muted)]">
            {initialAssignments.length === 0
              ? 'No payroll assignments have been configured yet.'
              : 'No payroll assignments match the current filters.'}
          </div>
        ) : (
          <div className="table-shell overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-slate-50 text-left text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold">Employee</th>
                  <th className="px-4 py-3 font-semibold">Code</th>
                  <th className="px-4 py-3 font-semibold">Department</th>
                  <th className="px-4 py-3 font-semibold">Office</th>
                  <th className="px-4 py-3 font-semibold">Structure</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Effective</th>
                  <th className="px-4 py-3 font-semibold">Gross</th>
                  <th className="px-4 py-3 font-semibold">Recurring</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredAssignments.map((assignment) => (
                  <tr key={assignment.id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-4">
                      <div className="font-medium text-slate-900">{assignment.employeeName}</div>
                      {!assignment.isActive ? (
                        <div className="mt-1 text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                          Disabled
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {assignment.employeeCode ?? 'No code'}
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {assignment.departmentName ?? 'No department'}
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {assignment.officeName ?? 'No office'}
                    </td>
                    <td className="px-4 py-4">
                      <div className="font-medium text-slate-900">{assignment.salaryStructureName}</div>
                      <div className="mt-1 text-xs uppercase tracking-[0.16em] text-[color:var(--text-soft)]">
                        {assignment.salaryStructureComponentCount} components
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className={assignment.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>
                        {assignment.status}
                      </span>
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      <div>{assignment.effectiveFrom}</div>
                      <div className="text-xs text-[color:var(--text-soft)]">
                        {assignment.effectiveTo ? `to ${assignment.effectiveTo}` : 'onward'}
                      </div>
                    </td>
                    <td className="px-4 py-4 font-semibold text-slate-900">
                      {assignment.monthlyGross.toFixed(2)}
                      <div className="mt-1 text-xs text-[color:var(--text-soft)]">
                        CTC {assignment.monthlyCtc?.toFixed(2) ?? 'Not set'}
                      </div>
                    </td>
                    <td className="px-4 py-4 font-semibold text-slate-900">
                      {assignment.recurringValueCount}
                    </td>
                    <td className="px-4 py-4">
                      <Link
                        href={`/app/employees/${assignment.employeeId}?tab=payroll`}
                        className="btn-secondary whitespace-nowrap"
                      >
                        Open employee
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
