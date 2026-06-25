'use client';

import { useMemo, useState, useTransition } from 'react';
import { PageHeader, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type AssignmentEmployee = {
  id: string;
  tenantId: string;
  displayName: string;
  employeeCode: string | null;
  email: string;
  designation: string | null;
  employmentStatus: string;
  managerEmployeeId: string | null;
};

type AssignmentRecord = {
  id: string;
  tenantId: string;
  performanceReviewTemplateId: string;
  employeeId: string;
  employee: AssignmentEmployee;
  createdAt: string;
  updatedAt: string;
};

type AssignmentPayload = {
  template: {
    id: string;
    tenantId: string;
    performanceReviewDefinitionId: string;
    performanceReviewName: string;
    performanceReviewOwnedBy: 'hr' | 'manager';
    templateName: string;
    description: string | null;
    cycleName: string;
    cadence: 'weekly' | 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';
    periodStart: string;
    periodEnd: string;
    status: 'draft' | 'ready' | 'active' | 'closed';
    assignmentCount: number;
    hasAssignedEmployees: boolean;
    performanceReviewCount: number;
    actions: readonly ['Prepare', 'Assign', 'View Performance Review'];
    createdAt: string;
    updatedAt: string;
  };
  assignments: AssignmentRecord[];
  employees: AssignmentEmployee[];
  assignmentModeOptions: ReadonlyArray<'selected' | 'all'>;
};

type PerformanceTemplateAssignmentsWorkspaceProps = {
  initialPayload: AssignmentPayload;
  ownerPath: 'hr' | 'manager';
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

export function PerformanceTemplateAssignmentsWorkspace({
  initialPayload,
  ownerPath
}: PerformanceTemplateAssignmentsWorkspaceProps) {
  const [payload, setPayload] = useState(initialPayload);
  const [search, setSearch] = useState('');
  const [assignMode, setAssignMode] = useState<'selected' | 'all'>(
    initialPayload.assignmentModeOptions.includes('all') ? 'selected' : 'selected'
  );
  const [selectedEmployeeIds, setSelectedEmployeeIds] = useState<string[]>([]);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ownerLabel = ownerPath === 'hr' ? 'Work' : 'Reporting Manager';
  const backHref = ownerPath === 'hr' ? '/app/work/performance' : '/ess/performance/manage';
  const selectedCount = selectedEmployeeIds.length;

  const assignedEmployeeIds = useMemo(
    () => new Set(payload.assignments.map((assignment) => assignment.employeeId)),
    [payload.assignments]
  );

  const loadAssignments = (nextSearch?: string) => {
    startTransition(async () => {
      try {
        setRequestError(null);
        const query = new URLSearchParams();
        query.set('ownerPath', ownerPath);

        const activeSearch = nextSearch ?? search;
        if (activeSearch.trim()) {
          query.set('search', activeSearch.trim());
        }

        const response = await requestJson<AssignmentPayload>(
          `/api/tenant/performance/templates/${payload.template.id}/assignments?${query.toString()}`
        );
        setPayload(response);
        setSelectedEmployeeIds((current) =>
          current.filter((employeeId) =>
            response.employees.some((employee) => employee.id === employeeId)
          )
        );
      } catch (loadError) {
        setRequestError(
          loadError instanceof Error ? loadError.message : 'Unable to load assignments'
        );
      }
    });
  };

  const toggleEmployeeSelection = (employeeId: string) => {
    setSelectedEmployeeIds((current) =>
      current.includes(employeeId)
        ? current.filter((id) => id !== employeeId)
        : [...current, employeeId]
    );
  };

  const assignSelectedEmployees = () => {
    startTransition(async () => {
      try {
        setRequestError(null);
        setStatusMessage(null);

        const response = await requestJson<AssignmentPayload>(
          `/api/tenant/performance/templates/${payload.template.id}/assignments`,
          {
            method: 'POST',
            body: JSON.stringify({
              ownerPath,
              assignMode,
              employeeIds: selectedEmployeeIds,
              search: search.trim() || undefined
            })
          }
        );

        setPayload(response);
        setSelectedEmployeeIds([]);
        setStatusMessage(
          assignMode === 'all'
            ? 'All matching active employees were assigned to the Performance Review template.'
            : selectedCount === 1
            ? 'Employee assigned to the Performance Review template.'
            : 'Employees assigned to the Performance Review template.'
        );
      } catch (assignError) {
        setRequestError(
          assignError instanceof Error ? assignError.message : 'Unable to assign employees'
        );
      }
    });
  };

  const removeAssignment = (employeeId: string) => {
    startTransition(async () => {
      try {
        setRequestError(null);
        setStatusMessage(null);

        const response = await requestJson<AssignmentPayload>(
          `/api/tenant/performance/templates/${payload.template.id}/assignments/${employeeId}`,
          {
            method: 'DELETE',
            body: JSON.stringify({
              ownerPath
            })
          }
        );

        setPayload(response);
        setStatusMessage('Employee assignment removed.');
      } catch (deleteError) {
        setRequestError(
          deleteError instanceof Error
            ? deleteError.message
            : 'Unable to remove assignment'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label={ownerLabel}
        title="Assign Performance Review"
        subtitle={`Assign ${payload.template.templateName} to active employees after preparation. One employee can be assigned only once to this Performance Review template.`}
        actions={
          <a href={backHref} className="btn-secondary">
            Back to templates
          </a>
        }
      />

      <section className="grid gap-4 md:grid-cols-3">
        <StatCard
          label="Template status"
          value={payload.template.status}
          hint="Assignments are allowed only after the template is prepared and active."
          tone={payload.template.status === 'active' ? 'success' : 'warning'}
        />
        <StatCard
          label="Assigned employees"
          value={payload.assignments.length}
          hint="Each employee can appear only once for this Performance Review template."
        />
        <StatCard
          label="Available employees"
          value={payload.employees.length}
          hint="Only active employees from this tenant are shown in the assignment search."
          tone="neutral"
        />
      </section>

      <SectionCard
        title="Employee assignment"
        description={`Performance Review: ${payload.template.performanceReviewName}. Cycle: ${payload.template.cycleName}.`}
        actions={
          <button
            type="button"
            onClick={assignSelectedEmployees}
            className="btn-primary"
            disabled={pending || (assignMode === 'selected' && selectedEmployeeIds.length === 0)}
          >
            {pending
              ? 'Saving...'
              : assignMode === 'all'
                ? 'Assign all employees'
                : `Assign selected${selectedCount ? ` (${String(selectedCount)})` : ''}`}
          </button>
        }
      >
        <div className="grid gap-4 lg:grid-cols-[20rem_minmax(0,1fr)]">
          <div className="space-y-4">
            {payload.assignmentModeOptions.includes('all') ? (
              <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span>Assignment mode</span>
                <div className="flex flex-wrap gap-3">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      name="assignment-mode"
                      checked={assignMode === 'selected'}
                      onChange={() => {
                        setAssignMode('selected');
                      }}
                      disabled={pending}
                    />
                    <span>Selected employees</span>
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="radio"
                      name="assignment-mode"
                      checked={assignMode === 'all'}
                      onChange={() => {
                        setAssignMode('all');
                        setSelectedEmployeeIds([]);
                      }}
                      disabled={pending}
                    />
                    <span>All matching active employees</span>
                  </label>
                </div>
              </div>
            ) : null}

            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Search employee
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
                className="control-input"
                placeholder="Name, employee code, or email"
              />
            </label>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  loadAssignments(search);
                }}
                className="btn-secondary"
                disabled={pending}
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  loadAssignments('');
                }}
                className="btn-secondary"
                disabled={pending}
              >
                Reset
              </button>
            </div>

            {requestError ? <p className="feedback-error">{requestError}</p> : null}
            {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
            {ownerPath === 'manager' ? (
              <p className="text-sm text-[color:var(--text-muted)]">
                Only employees who report to you are shown here.
              </p>
            ) : null}
          </div>

          <div className="space-y-6">
            <div className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white">
              <div className="border-b border-[color:var(--border)] px-4 py-3">
                <h3 className="text-base font-semibold text-slate-900">Available employees</h3>
              </div>
              <div className="divide-y divide-[color:var(--border)]">
                {payload.employees.length ? (
                  payload.employees.map((employee) => (
                    <label
                      key={employee.id}
                      className="flex cursor-pointer items-start gap-3 px-4 py-4"
                    >
                      <input
                        type="checkbox"
                        checked={selectedEmployeeIds.includes(employee.id)}
                        onChange={() => {
                          toggleEmployeeSelection(employee.id);
                        }}
                        className="mt-1 h-4 w-4 rounded border-[color:var(--border)]"
                        disabled={
                          pending ||
                          assignMode === 'all' ||
                          assignedEmployeeIds.has(employee.id)
                        }
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{employee.displayName}</p>
                        <p className="text-sm text-[color:var(--text-muted)]">
                          {employee.employeeCode?.trim() || 'No employee code'} · {employee.email}
                        </p>
                        <p className="text-xs uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                          {employee.designation?.trim() || 'No designation'}
                        </p>
                      </div>
                    </label>
                  ))
                ) : (
                  <div className="px-4 py-6 text-sm text-[color:var(--text-muted)]">
                    No active employees match the current search.
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-[var(--radius-xl)] border border-[color:var(--border)] bg-white">
              <div className="border-b border-[color:var(--border)] px-4 py-3">
                <h3 className="text-base font-semibold text-slate-900">Assigned employees</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-[color:var(--border)] text-sm">
                  <thead className="bg-[color:var(--surface-muted)] text-left text-[color:var(--text-muted)]">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Employee</th>
                      <th className="px-4 py-3 font-semibold">Employee code</th>
                      <th className="px-4 py-3 font-semibold">Email</th>
                      <th className="px-4 py-3 font-semibold">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color:var(--border)] bg-white">
                    {payload.assignments.length ? (
                      payload.assignments.map((assignment) => (
                        <tr key={assignment.id}>
                          <td className="px-4 py-4 align-top">
                            <p className="font-semibold text-slate-900">
                              {assignment.employee.displayName}
                            </p>
                            <p className="mt-1 text-xs uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                              {assignment.employee.designation?.trim() || 'No designation'}
                            </p>
                          </td>
                          <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                            {assignment.employee.employeeCode?.trim() || 'No employee code'}
                          </td>
                          <td className="px-4 py-4 align-top text-[color:var(--text-muted)]">
                            {assignment.employee.email}
                          </td>
                          <td className="px-4 py-4 align-top">
                            <button
                              type="button"
                              onClick={() => {
                                removeAssignment(assignment.employeeId);
                              }}
                              className="btn-secondary !px-3 !py-2"
                              disabled={pending}
                            >
                              Remove
                            </button>
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-4 py-6 text-sm text-[color:var(--text-muted)]"
                        >
                          No employees are assigned to this Performance Review template yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </SectionCard>
    </div>
  );
}
