'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useEffect, useState, useTransition } from 'react';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import {
  DEFAULT_TIMEZONE,
  getInitialTimezoneOptions,
  getTimezoneOptions,
  mergeTimezoneOptions,
  normalizeTimezone
} from '@/shared/config/timezones';

type Department = {
  id: string;
  tenantId: string;
  name: string;
  code: string | null;
  timezone: string;
  status: 'active' | 'archived';
  createdAt: string | Date;
  updatedAt: string | Date;
};
type DepartmentStatusAction = 'archive' | 'restore';
type DepartmentStatusTarget = {
  department: Department;
  action: DepartmentStatusAction;
};
type DepartmentLoadingState =
  | { action: 'refresh' | 'save'; departmentId?: undefined }
  | { action: 'archive' | 'restore' | 'remove_assignment'; departmentId: string }
  | null;

type WorkSchedule = {
  id: string;
  name: string;
  timezone: string;
  totalWeeklyHoursLabel: string;
  status?: 'active' | 'archived';
};

type WorkScheduleAssignment = {
  id: string;
  assigneeType: 'employee' | 'department' | 'office' | 'tenant';
  assigneeId: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  workSchedule: WorkSchedule;
};

type DepartmentManagerInitialData = {
  departments: Department[];
  workSchedules: WorkSchedule[];
  assignments: WorkScheduleAssignment[];
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const getRequestErrorMessage = (body: unknown): string => {
  if (!isRecord(body)) {
    return 'Request failed';
  }

  const error = body.error;
  if (isRecord(error) && typeof error.message === 'string') {
    return error.message;
  }

  if (typeof body.message === 'string') {
    return body.message;
  }

  return 'Request failed';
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
    throw new Error(getRequestErrorMessage(data));
  }

  return data as T;
};

const InlineSpinner = () => (
  <span
    aria-hidden="true"
    className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-r-transparent"
  />
);

export function DepartmentManager({ initialData }: { initialData?: DepartmentManagerInitialData | null }) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const [departments, setDepartments] = useState<Department[]>(
    (initialData?.departments ?? []).map((department) => ({
      ...department,
      timezone: normalizeTimezone(department.timezone) || DEFAULT_TIMEZONE
    }))
  );
  const [assignments, setAssignments] = useState<WorkScheduleAssignment[]>(
    initialData?.assignments ?? []
  );
  const [workSchedules, setWorkSchedules] = useState<WorkSchedule[]>(
    (initialData?.workSchedules ?? []).filter((schedule) => schedule.status !== 'archived')
  );
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>(() =>
    getInitialTimezoneOptions()
  );
  const [timezone, setTimezone] = useState(DEFAULT_TIMEZONE);
  const [workScheduleId, setWorkScheduleId] = useState('');
  const [workScheduleEffectiveFrom, setWorkScheduleEffectiveFrom] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [statusTarget, setStatusTarget] = useState<DepartmentStatusTarget | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingState, setLoadingState] = useState<DepartmentLoadingState>(null);
  const [pending, startTransition] = useTransition();

  const todayIso = new Date().toISOString().slice(0, 10);

  const loadData = (showSpinner = true) => {
    if (showSpinner) {
      setLoadingState({ action: 'refresh' });
    }
    startTransition(async () => {
      setError(null);
      try {
        const [departmentResponse, scheduleResponse, assignmentResponse] = await Promise.all([
          requestJson<{ departments: Department[] }>('/api/tenant/departments'),
          requestJson<{ workSchedules: WorkSchedule[] }>('/api/tenant/work-schedules'),
          requestJson<{ assignments: WorkScheduleAssignment[] }>(
            `/api/tenant/work-schedule-assignments?assigneeType=department&activeOn=${encodeURIComponent(
              new Date().toISOString()
            )}`
          )
        ]);
        setDepartments(
          departmentResponse.departments.map((department) => ({
            ...department,
            timezone: normalizeTimezone(department.timezone) || DEFAULT_TIMEZONE
          }))
        );
        setWorkSchedules(
          scheduleResponse.workSchedules.filter((schedule) => schedule.status !== 'archived')
        );
        setAssignments(assignmentResponse.assignments);
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load departments'
        );
      } finally {
        if (showSpinner) {
          setLoadingState(null);
        }
      }
    });
  };

  useEffect(() => {
    if (initialData) {
      return;
    }

    loadData(false);
  }, [initialData]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setTimezoneOptions((current) => mergeTimezoneOptions(current, getTimezoneOptions()));
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, []);

  const findAssignment = (departmentId: string) =>
    assignments.find(
      (assignment) =>
        assignment.assigneeType === 'department' && assignment.assigneeId === departmentId
    );

  const activeDepartments = departments.filter((department) => department.status === 'active');
  const assignedDepartments = assignments.filter(
    (assignment) => assignment.assigneeType === 'department'
  ).length;
  const visibleDepartments = departments.filter((department) => {
    if (!search.trim()) {
      return true;
    }

    const term = search.trim().toLowerCase();
    return (
      department.name.toLowerCase().includes(term) ||
      (department.code ?? '').toLowerCase().includes(term)
    );
  });

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCode('');
    setTimezone(DEFAULT_TIMEZONE);
    setWorkScheduleId('');
    setWorkScheduleEffectiveFrom(todayIso);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setEditingId(null);
    setName('');
    setCode('');
    setTimezone(DEFAULT_TIMEZONE);
    setWorkScheduleId('');
    setWorkScheduleEffectiveFrom(todayIso);
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const submitDepartment = () => {
    setError(null);
    setStatusMessage(null);
    setLoadingState({ action: 'save' });

    startTransition(async () => {
      try {
        if (editingId) {
          await requestJson<{ department: Department }>(
            `/api/tenant/departments/${editingId}`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                name,
                code,
                timezone
              })
            }
          );

          const existingAssignment = findAssignment(editingId);
          if (workScheduleId) {
            if (existingAssignment) {
              await requestJson<{ assignment: WorkScheduleAssignment }>(
                `/api/tenant/work-schedule-assignments/${existingAssignment.id}`,
                {
                  method: 'PATCH',
                  body: JSON.stringify({
                    workScheduleId,
                    effectiveFrom: workScheduleEffectiveFrom
                  })
                }
              );
            } else {
              await requestJson<{ assignment: WorkScheduleAssignment }>(
                '/api/tenant/work-schedule-assignments',
                {
                  method: 'POST',
                  body: JSON.stringify({
                    assigneeType: 'department',
                    assigneeId: editingId,
                    workScheduleId,
                    effectiveFrom: workScheduleEffectiveFrom
                  })
                }
              );
            }
          }
          setStatusMessage('Department updated.');
        } else {
          const response = await requestJson<{ department: Department }>('/api/tenant/departments', {
            method: 'POST',
            body: JSON.stringify({
              name,
              code,
              timezone
            })
          });

          if (workScheduleId) {
            await requestJson<{ assignment: WorkScheduleAssignment }>(
              '/api/tenant/work-schedule-assignments',
              {
                method: 'POST',
                body: JSON.stringify({
                  assigneeType: 'department',
                  assigneeId: response.department.id,
                  workScheduleId,
                  effectiveFrom: workScheduleEffectiveFrom
                })
              }
            );
          }
          setStatusMessage('Department created.');
        }

        resetForm();
        loadData(false);
      } catch (submitError) {
        setError(
          submitError instanceof Error ? submitError.message : 'Unable to save department'
        );
      } finally {
        setLoadingState(null);
      }
    });
  };

  const startEdit = (department: Department) => {
    const assignment = findAssignment(department.id);
    setEditingId(department.id);
    setName(department.name);
    setCode(department.code ?? '');
    setTimezone(normalizeTimezone(department.timezone) || DEFAULT_TIMEZONE);
    setWorkScheduleId(assignment?.workSchedule.id ?? '');
    setWorkScheduleEffectiveFrom(assignment?.effectiveFrom.slice(0, 10) ?? todayIso);
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const changeDepartmentStatus = (
    department: Department,
    action: DepartmentStatusAction
  ) => {
    setError(null);
    setStatusMessage(null);
    setLoadingState({ action, departmentId: department.id });

    startTransition(async () => {
      try {
        if (action === 'archive') {
          await requestJson<{ department: Department }>(
            `/api/tenant/departments/${department.id}`,
            {
              method: 'DELETE'
            }
          );
          setStatusMessage(`Department "${department.name}" archived.`);
        } else {
          await requestJson<{ department: Department }>(
            `/api/tenant/departments/${department.id}`,
            {
              method: 'PATCH',
              body: JSON.stringify({ action: 'restore' })
            }
          );
          setStatusMessage(`Department "${department.name}" restored.`);
        }

        if (editingId === department.id) {
          resetForm();
        }
        loadData(false);
      } catch (statusError) {
        setError(
          statusError instanceof Error
            ? statusError.message
            : action === 'archive'
              ? 'Unable to archive department'
              : 'Unable to restore department'
        );
      } finally {
        setLoadingState(null);
      }
    });
  };

  const openStatusModal = (department: Department, action: DepartmentStatusAction) => {
    setStatusTarget({ department, action });
    setError(null);
    setStatusMessage(null);
  };

  const closeStatusModal = () => {
    if (
      pending ||
      loadingState?.action === 'archive' ||
      loadingState?.action === 'restore'
    ) {
      return;
    }
    setStatusTarget(null);
  };

  const confirmStatusChange = () => {
    if (!statusTarget) {
      return;
    }
    const target = statusTarget;
    setStatusTarget(null);
    changeDepartmentStatus(target.department, target.action);
  };

  const removeAssignment = (departmentId: string) => {
    const assignment = findAssignment(departmentId);
    if (!assignment) {
      return;
    }

    setError(null);
    setStatusMessage(null);
    setLoadingState({ action: 'remove_assignment', departmentId });

    startTransition(async () => {
      try {
        await requestJson<{ assignment: WorkScheduleAssignment }>(
          `/api/tenant/work-schedule-assignments/${assignment.id}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              action: 'end',
              effectiveTo: new Date().toISOString()
            })
          }
        );
        if (editingId === departmentId) {
          setWorkScheduleId('');
          setWorkScheduleEffectiveFrom(todayIso);
        }
        setStatusMessage('Department schedule assignment removed.');
        loadData(false);
      } catch (assignmentError) {
        setError(
          assignmentError instanceof Error
            ? assignmentError.message
            : 'Unable to remove department schedule assignment'
        );
      } finally {
        setLoadingState(null);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total departments"
          value={departments.length}
          hint="All configured departments in this tenant."
          tone="brand"
        />
        <StatCard
          label="Active"
          value={activeDepartments.length}
          hint="Departments currently available for employee assignment."
          tone="success"
        />
        <StatCard
          label="Direct schedule"
          value={assignedDepartments}
          hint="Departments with a direct work schedule assignment."
          tone="neutral"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={() => {
            loadData(true);
          }}
          disabled={Boolean(loadingState)}
          className="btn-secondary inline-flex items-center gap-2"
        >
          {loadingState?.action === 'refresh' ? <InlineSpinner /> : null}
          {loadingState?.action === 'refresh' ? 'Refreshing...' : 'Refresh'}
        </button>
        <button
          type="button"
          onClick={() => {
            openCreateDrawer();
          }}
          disabled={Boolean(loadingState)}
          className="btn-primary"
        >
          Add department
        </button>
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Department list">
        <div className="space-y-4">
          <div className="flex justify-end">
            <div className="control-input min-w-[16rem]">
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
                className="w-full bg-transparent text-sm text-[color:var(--text)] outline-none"
                placeholder="Search departments"
              />
            </div>
          </div>

          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[1.1fr_0.7fr_1fr_1.1fr_0.7fr_0.8fr]">
              <span>Department</span>
              <span>Code</span>
              <span>Timezone</span>
              <span>Work schedule</span>
              <span>Status</span>
              <span>Action</span>
            </div>

            {visibleDepartments.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No departments match the current search.
              </div>
            ) : (
              visibleDepartments.map((department) => {
                const assignment = findAssignment(department.id);

                return (
                <div
                  key={department.id}
                  className="table-grid-row lg:grid-cols-[1.1fr_0.7fr_1fr_1.1fr_0.7fr_0.8fr]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{department.name}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Updated {formatDisplayDate(department.updatedAt, '--', dateDisplaySettings)}
                    </p>
                  </div>
                  <p className="text-sm text-slate-700">{department.code ?? 'Not set'}</p>
                  <p className="text-sm text-slate-700">{department.timezone}</p>
                  <div className="min-w-0">
                    {assignment ? (
                      <>
                        <p className="text-sm font-semibold text-slate-900">
                          {assignment.workSchedule.name}
                        </p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          Direct from {formatDisplayDate(assignment.effectiveFrom, '--', dateDisplaySettings)}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-slate-900">
                          No direct assignment
                        </p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          Uses the office or tenant default schedule.
                        </p>
                      </>
                    )}
                  </div>
                  <div>
                    <span
                      className={
                        department.status === 'active'
                          ? 'status-pill-success'
                          : 'status-pill-neutral'
                      }
                    >
                      {department.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                    onClick={() => {
                      startEdit(department);
                    }}
                      disabled={Boolean(loadingState)}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      Edit
                    </button>
                    {department.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => {
                          openStatusModal(department, 'archive');
                        }}
                        disabled={Boolean(loadingState)}
                        className="btn-accent !rounded-full !px-4 !py-2"
                      >
                        Archive
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          openStatusModal(department, 'restore');
                        }}
                        disabled={Boolean(loadingState)}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                </div>
              );
              })
            )}
          </div>
        </div>
      </SectionCard>

      <ConfirmModal
        open={Boolean(statusTarget)}
        title={statusTarget?.action === 'restore' ? 'Restore department' : 'Archive department'}
        message={
          statusTarget
            ? (
                <>
                  {statusTarget.action === 'restore' ? (
                    <>
                      This will restore{' '}
                      <strong className="text-slate-900">{statusTarget.department.name}</strong>{' '}
                      and make it available again for employee setup and new work-schedule
                      assignments.
                    </>
                  ) : (
                    <>
                      This will archive{' '}
                      <strong className="text-slate-900">{statusTarget.department.name}</strong>. Archived
                      departments should not be used for new employee setup or new work-schedule
                      assignments.
                    </>
                  )}
                </>
              )
            : ''
        }
        confirmLabel={
          loadingState?.action === 'archive' || loadingState?.action === 'restore'
            ? loadingState.action === 'restore'
              ? 'Restoring...'
              : 'Archiving...'
            : statusTarget?.action === 'restore'
              ? 'Restore department'
              : 'Archive department'
        }
        confirmButtonClassName="btn-primary"
        pending={loadingState?.action === 'archive' || loadingState?.action === 'restore'}
        onConfirm={confirmStatusChange}
        onCancel={closeStatusModal}
      />

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close department drawer"
            className="app-drawer-backdrop"
            onClick={() => {
              resetForm();
            }}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Department details</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingId ? 'Update department' : 'Add department'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Add the department name, optional code, timezone, and work schedule details.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  resetForm();
                }}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Department name</FormLabel>
                <input
                  value={name}
                  onChange={(event) => {
                    setName(event.target.value);
                  }}
                  className="control-input"
                  placeholder="Human Resources"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Department code
                <input
                  value={code}
                  onChange={(event) => {
                    setCode(event.target.value);
                  }}
                  className="control-input"
                  placeholder="HR"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Timezone</FormLabel>
                <select
                  value={timezone}
                  onChange={(event) => {
                    setTimezone(event.target.value);
                  }}
                  className="control-input"
                >
                  {timezoneOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] px-4 py-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Direct work schedule</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    Assign a work schedule if this department follows a different schedule from the office or tenant default.
                  </p>
                </div>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Work schedule
                  <select
                    value={workScheduleId}
                    onChange={(event) => {
                      setWorkScheduleId(event.target.value);
                    }}
                    className="control-input"
                  >
                    <option value="">No direct assignment</option>
                    {workSchedules.map((schedule) => (
                      <option key={schedule.id} value={schedule.id}>
                        {schedule.name} - {schedule.totalWeeklyHoursLabel} - {schedule.timezone}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Effective from
                  <FormattedDateInput
                                        value={workScheduleEffectiveFrom}
                    onChange={(event) => {
                      setWorkScheduleEffectiveFrom(event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                {editingId && workScheduleId ? (
                  <button
                    type="button"
                    onClick={() => {
                      removeAssignment(editingId);
                    }}
                    disabled={Boolean(loadingState)}
                    className="btn-secondary inline-flex items-center gap-2"
                  >
                    {loadingState?.action === 'remove_assignment' && loadingState.departmentId === editingId ? (
                      <InlineSpinner />
                    ) : null}
                    {loadingState?.action === 'remove_assignment' && loadingState.departmentId === editingId
                      ? 'Removing...'
                      : 'Remove direct assignment'}
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    submitDepartment();
                  }}
                  disabled={Boolean(loadingState)}
                  className="btn-primary inline-flex items-center gap-2"
                >
                  {loadingState?.action === 'save' ? <InlineSpinner /> : null}
                  {loadingState?.action === 'save'
                    ? 'Saving...'
                    : editingId
                      ? 'Update department'
                      : 'Create department'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                  }}
                  disabled={Boolean(loadingState)}
                  className="btn-secondary"
                >
                  Cancel
                </button>
              </div>

              {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
              {error ? <p className="feedback-error">{error}</p> : null}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}

