'use client';

import { FormattedDateInput } from '@/components/shared/formatted-date-input';

import { useEffect, useState, useTransition } from 'react';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';
import {
  getInitialTimezoneOptions,
  getTimezoneOptions,
  mergeTimezoneOptions,
  normalizeTimezone
} from '@/shared/config/timezones';

type Office = {
  id: string;
  tenantId: string;
  name: string;
  country: string;
  timezone: string;
  contactNumber: string | null;
  contactEmail: string | null;
  isHq: boolean;
  status: 'active' | 'archived';
  createdAt: string | Date;
  updatedAt: string | Date;
};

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

type OfficeManagerInitialData = {
  offices: Office[];
  workSchedules: WorkSchedule[];
  assignments: WorkScheduleAssignment[];
};

type OfficeFormState = {
  name: string;
  country: string;
  timezone: string;
  contactNumber: string;
  contactEmail: string;
  isHq: boolean;
  workScheduleId: string;
  workScheduleEffectiveFrom: string;
};

const DEFAULT_FORM_STATE: OfficeFormState = {
  name: '',
  country: '',
  timezone: '',
  contactNumber: '',
  contactEmail: '',
  isHq: false,
  workScheduleId: '',
  workScheduleEffectiveFrom: new Date().toISOString().slice(0, 10)
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const text = await response.text();
  const data = text ? (JSON.parse(text) as { error?: { message?: string } }) : null;

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

export function OfficeManager({ initialData }: { initialData?: OfficeManagerInitialData | null }) {
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const [offices, setOffices] = useState<Office[]>(
    (initialData?.offices ?? []).map((office) => ({
      ...office,
      timezone: normalizeTimezone(office.timezone) || ''
    }))
  );
  const [assignments, setAssignments] = useState<WorkScheduleAssignment[]>(
    initialData?.assignments ?? []
  );
  const [workSchedules, setWorkSchedules] = useState<WorkSchedule[]>(
    (initialData?.workSchedules ?? []).filter((schedule) => schedule.status !== 'archived')
  );
  const [formState, setFormState] = useState<OfficeFormState>(DEFAULT_FORM_STATE);
  const [timezoneOptions, setTimezoneOptions] = useState<string[]>(() =>
    getInitialTimezoneOptions()
  );
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<Office | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<Office | null>(null);
  const [editingOfficeId, setEditingOfficeId] = useState<string | null>(null);
  const [listLoading, setListLoading] = useState(!initialData);
  const [rowActionOfficeId, setRowActionOfficeId] = useState<string | null>(null);
  const [rowActionType, setRowActionType] = useState<'archive' | 'restore' | null>(null);
  const [rowActionErrorOfficeId, setRowActionErrorOfficeId] = useState<string | null>(null);
  const [rowActionErrorMessage, setRowActionErrorMessage] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadData = () => {
    setListLoading(true);
    startTransition(async () => {
      setError(null);
      try {
        const [officeResponse, scheduleResponse, assignmentResponse] = await Promise.all([
          requestJson<{ offices: Office[] }>('/api/tenant/offices'),
          requestJson<{ workSchedules: WorkSchedule[] }>('/api/tenant/work-schedules'),
          requestJson<{ assignments: WorkScheduleAssignment[] }>(
            `/api/tenant/work-schedule-assignments?assigneeType=office&activeOn=${encodeURIComponent(
              new Date().toISOString()
            )}`
          )
        ]);
        setOffices(
          officeResponse.offices.map((office) => ({
            ...office,
            timezone: normalizeTimezone(office.timezone) || ''
          }))
        );
        setWorkSchedules(
          scheduleResponse.workSchedules.filter((schedule) => schedule.status !== 'archived')
        );
        setAssignments(assignmentResponse.assignments);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load offices');
      } finally {
        setListLoading(false);
      }
    });
  };

  useEffect(() => {
    if (initialData) {
      return;
    }

    loadData();
  }, [initialData]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      setTimezoneOptions((current) => mergeTimezoneOptions(current, getTimezoneOptions()));
    }, 0);

    return () => {
      window.clearTimeout(timeoutId);
    };
  }, []);

  const updateForm = <K extends keyof OfficeFormState>(key: K, value: OfficeFormState[K]) => {
    setFormState((current) => ({
      ...current,
      [key]: value
    }));
  };

  const resetForm = () => {
    setEditingOfficeId(null);
    setFormState(DEFAULT_FORM_STATE);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setEditingOfficeId(null);
    setFormState(DEFAULT_FORM_STATE);
    setStatusMessage(null);
    setError(null);
    setRowActionErrorOfficeId(null);
    setRowActionErrorMessage(null);
    setDrawerOpen(true);
  };

  const startEdit = (office: Office) => {
    const assignment = assignments.find(
      (item) => item.assigneeType === 'office' && item.assigneeId === office.id
    );
    setEditingOfficeId(office.id);
    setFormState({
      name: office.name,
      country: office.country,
      timezone: normalizeTimezone(office.timezone) || '',
      contactNumber: office.contactNumber ?? '',
      contactEmail: office.contactEmail ?? '',
      isHq: office.isHq,
      workScheduleId: assignment?.workSchedule.id ?? '',
      workScheduleEffectiveFrom:
        assignment?.effectiveFrom.slice(0, 10) ?? new Date().toISOString().slice(0, 10)
    });
    setStatusMessage(null);
    setError(null);
    setRowActionErrorOfficeId(null);
    setRowActionErrorMessage(null);
    setDrawerOpen(true);
  };

  const saveOffice = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const payload = {
          name: formState.name,
          country: formState.country,
          timezone: formState.timezone,
          contactNumber: formState.contactNumber || null,
          contactEmail: formState.contactEmail || null,
          isHq: formState.isHq
        };

        if (editingOfficeId) {
          await requestJson<{ office: Office }>(`/api/tenant/offices/${editingOfficeId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });

          const existingAssignment = assignments.find(
            (item) => item.assigneeType === 'office' && item.assigneeId === editingOfficeId
          );

          if (formState.workScheduleId) {
            if (existingAssignment) {
              await requestJson<{ assignment: WorkScheduleAssignment }>(
                `/api/tenant/work-schedule-assignments/${existingAssignment.id}`,
                {
                  method: 'PATCH',
                  body: JSON.stringify({
                    workScheduleId: formState.workScheduleId,
                    effectiveFrom: formState.workScheduleEffectiveFrom
                  })
                }
              );
            } else {
              await requestJson<{ assignment: WorkScheduleAssignment }>(
                '/api/tenant/work-schedule-assignments',
                {
                  method: 'POST',
                  body: JSON.stringify({
                    assigneeType: 'office',
                    assigneeId: editingOfficeId,
                    workScheduleId: formState.workScheduleId,
                    effectiveFrom: formState.workScheduleEffectiveFrom
                  })
                }
              );
            }
          }
          setStatusMessage('Office updated.');
        } else {
          const response = await requestJson<{ office: Office }>('/api/tenant/offices', {
            method: 'POST',
            body: JSON.stringify(payload)
          });

          if (formState.workScheduleId) {
            await requestJson<{ assignment: WorkScheduleAssignment }>(
              '/api/tenant/work-schedule-assignments',
              {
                method: 'POST',
                body: JSON.stringify({
                  assigneeType: 'office',
                  assigneeId: response.office.id,
                  workScheduleId: formState.workScheduleId,
                  effectiveFrom: formState.workScheduleEffectiveFrom
                })
              }
            );
          }
          setStatusMessage('Office created.');
        }

        resetForm();
        loadData();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save office');
      }
    });
  };

  const archiveItem = (office: Office) => {
    setStatusMessage(null);
    setError(null);
    setRowActionErrorOfficeId(null);
    setRowActionErrorMessage(null);
    setRowActionOfficeId(office.id);
    setRowActionType('archive');

    startTransition(async () => {
      try {
        await requestJson<{ office: Office }>(`/api/tenant/offices/${office.id}`, {
          method: 'DELETE'
        });
        setStatusMessage(`Office "${office.name}" archived.`);
        if (editingOfficeId === office.id) {
          resetForm();
        }
        loadData();
      } catch (archiveError) {
        const message =
          archiveError instanceof Error ? archiveError.message : 'Unable to archive office';
        setError(message);
        setRowActionErrorOfficeId(office.id);
        setRowActionErrorMessage(message);
      } finally {
        setRowActionOfficeId(null);
        setRowActionType(null);
      }
    });
  };

  const openArchiveModal = (office: Office) => {
    setArchiveTarget(office);
    setStatusMessage(null);
    setError(null);
    setRowActionErrorOfficeId(null);
    setRowActionErrorMessage(null);
  };

  const openRestoreModal = (office: Office) => {
    setRestoreTarget(office);
    setStatusMessage(null);
    setError(null);
    setRowActionErrorOfficeId(null);
    setRowActionErrorMessage(null);
  };

  const closeArchiveModal = () => {
    if (pending) {
      return;
    }
    setArchiveTarget(null);
  };

  const closeRestoreModal = () => {
    if (pending) {
      return;
    }
    setRestoreTarget(null);
  };

  const confirmArchiveOffice = () => {
    if (!archiveTarget) {
      return;
    }
    const target = archiveTarget;
    setArchiveTarget(null);
    archiveItem(target);
  };

  const restoreItem = (office: Office) => {
    setStatusMessage(null);
    setError(null);
    setRowActionErrorOfficeId(null);
    setRowActionErrorMessage(null);
    setRowActionOfficeId(office.id);
    setRowActionType('restore');

    startTransition(async () => {
      try {
        await requestJson<{ office: Office }>(`/api/tenant/offices/${office.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ action: 'restore' })
        });
        setStatusMessage(`Office "${office.name}" restored to active.`);
        loadData();
      } catch (restoreError) {
        const message =
          restoreError instanceof Error ? restoreError.message : 'Unable to restore office';
        setError(message);
        setRowActionErrorOfficeId(office.id);
        setRowActionErrorMessage(message);
      } finally {
        setRowActionOfficeId(null);
        setRowActionType(null);
      }
    });
  };

  const confirmRestoreOffice = () => {
    if (!restoreTarget) {
      return;
    }
    const target = restoreTarget;
    setRestoreTarget(null);
    restoreItem(target);
  };

  const removeAssignment = (officeId: string) => {
    const assignment = assignments.find(
      (item) => item.assigneeType === 'office' && item.assigneeId === officeId
    );
    if (!assignment) {
      return;
    }

    setStatusMessage(null);
    setError(null);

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
        if (editingOfficeId === officeId) {
          updateForm('workScheduleId', '');
          updateForm('workScheduleEffectiveFrom', new Date().toISOString().slice(0, 10));
        }
        setStatusMessage('Office schedule assignment removed.');
        loadData();
      } catch (assignmentError) {
        setError(
          assignmentError instanceof Error
            ? assignmentError.message
            : 'Unable to remove office schedule assignment'
        );
      }
    });
  };

  const activeOffices = offices.filter((office) => office.status === 'active');
  const assignedOffices = assignments.filter(
    (assignment) => assignment.assigneeType === 'office'
  ).length;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total offices"
          value={offices.length}
          hint="All office records configured for this tenant."
          tone="brand"
        />
        <StatCard
          label="Active"
          value={activeOffices.length}
          hint="Office records currently available to use."
          tone="success"
        />
        <StatCard
          label="Direct schedule"
          value={assignedOffices}
          hint="Offices with a direct work schedule assignment."
          tone="neutral"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={loadData} className="btn-secondary">
          Refresh
        </button>
        <button type="button" onClick={openCreateDrawer} className="btn-primary">
          Add office
        </button>
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Office list">
        <div className="grid gap-4">
          {listLoading ? (
            Array.from({ length: 3 }).map((_, index) => (
              <article key={`office-skeleton-${String(index)}`} className="surface-card p-5">
                <div className="space-y-4 animate-pulse">
                  <div className="h-6 w-40 rounded bg-slate-200" />
                  <div className="h-4 w-28 rounded bg-slate-200" />
                  <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    <div className="h-12 rounded bg-slate-100" />
                    <div className="h-12 rounded bg-slate-100" />
                    <div className="h-12 rounded bg-slate-100" />
                    <div className="h-12 rounded bg-slate-100" />
                  </div>
                </div>
              </article>
            ))
          ) : offices.length === 0 ? (
            <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No offices yet. Add your first office to get started.
            </div>
          ) : (
            offices.map((office) => {
              const assignment = assignments.find(
                (item) => item.assigneeType === 'office' && item.assigneeId === office.id
              );
              const actionBusy = rowActionOfficeId === office.id;
              const rowError =
                rowActionErrorOfficeId === office.id ? rowActionErrorMessage : null;

              return (
              <article key={office.id} className="surface-card p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-xl font-semibold text-slate-900">{office.name}</h3>
                      {office.isHq ? <span className="status-pill-brand">HQ</span> : null}
                      <span
                        className={
                          office.status === 'active'
                            ? 'status-pill-success'
                            : 'status-pill-neutral'
                        }
                      >
                        {office.status}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                      {office.country}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        startEdit(office);
                      }}
                      disabled={pending || actionBusy}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      Edit
                    </button>
                    {office.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => {
                          openArchiveModal(office);
                        }}
                        disabled={pending || actionBusy}
                        className="btn-accent !rounded-full !px-4 !py-2"
                      >
                        {actionBusy && rowActionType === 'archive' ? 'Archiving...' : 'Archive'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          openRestoreModal(office);
                        }}
                        disabled={pending || actionBusy}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        {actionBusy && rowActionType === 'restore' ? 'Restoring...' : 'Restore'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      Timezone
                    </p>
                    <p className="mt-2 text-sm text-slate-900">{office.timezone}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      Contact number
                    </p>
                    <p className="mt-2 text-sm text-slate-900">{office.contactNumber ?? 'Not set'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      Contact email
                    </p>
                    <p className="mt-2 text-sm text-slate-900">{office.contactEmail ?? 'Not set'}</p>
                  </div>
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[color:var(--text-soft)]">
                      Work schedule
                    </p>
                    {assignment ? (
                      <>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          {assignment.workSchedule.name}
                        </p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          Direct from {formatDisplayDate(assignment.effectiveFrom, '--', dateDisplaySettings)}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="mt-2 text-sm font-semibold text-slate-900">
                          No direct assignment
                        </p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          Uses the tenant default schedule.
                        </p>
                      </>
                    )}
                  </div>
                </div>
                {rowError ? (
                  <p className="feedback-error mt-4">{rowError}</p>
                ) : null}
              </article>
            );
            })
          )}
        </div>
      </SectionCard>

      <ConfirmModal
        open={Boolean(archiveTarget)}
        title="Archive office"
        message={
          archiveTarget
            ? (
                <>
                  This will archive <strong className="text-slate-900">{archiveTarget.name}</strong>. Archived
                  offices should not be used for new employee setup or new work-schedule assignments.
                </>
              )
            : ''
        }
        confirmLabel={pending ? 'Archiving...' : 'Archive office'}
        confirmButtonClassName="btn-primary"
        pending={pending}
        onConfirm={confirmArchiveOffice}
        onCancel={closeArchiveModal}
      />

      <ConfirmModal
        open={Boolean(restoreTarget)}
        title="Restore office"
        message={
          restoreTarget
            ? (
                <>
                  This will restore <strong className="text-slate-900">{restoreTarget.name}</strong> to
                  active status. Restored offices can be used again in employee setup and assignments.
                </>
              )
            : ''
        }
        confirmLabel={pending ? 'Restoring...' : 'Restore office'}
        confirmButtonClassName="btn-primary"
        pending={pending}
        onConfirm={confirmRestoreOffice}
        onCancel={closeRestoreModal}
      />

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close office drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Office details</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingOfficeId ? 'Update office' : 'Add office'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Add the office name, location, timezone, contact details, and HQ status.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Office name</FormLabel>
                <input
                  value={formState.name}
                  onChange={(event) => {
                    updateForm('name', event.target.value);
                  }}
                  className="control-input"
                  placeholder="Jakarta HQ"
                />
              </label>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Country</FormLabel>
                  <input
                    value={formState.country}
                    onChange={(event) => {
                      updateForm('country', event.target.value);
                    }}
                    className="control-input"
                    placeholder="India"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Timezone</FormLabel>
                  <select
                    value={formState.timezone}
                    onChange={(event) => {
                      updateForm('timezone', event.target.value);
                    }}
                    className="control-input"
                    required
                  >
                    <option value="">Select timezone</option>
                    {timezoneOptions.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Contact number
                  <input
                    value={formState.contactNumber}
                    onChange={(event) => {
                      updateForm('contactNumber', event.target.value);
                    }}
                    className="control-input"
                    placeholder="+91 99999 99999"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Contact email
                  <input
                    value={formState.contactEmail}
                    onChange={(event) => {
                      updateForm('contactEmail', event.target.value);
                    }}
                    className="control-input"
                    placeholder="office@company.com"
                  />
                </label>
              </div>

              <label className="flex items-center gap-3 text-sm font-semibold text-slate-900">
                <input
                  type="checkbox"
                  checked={formState.isHq}
                  onChange={(event) => {
                    updateForm('isHq', event.target.checked);
                  }}
                  className="h-4 w-4 rounded border-[color:var(--border-strong)]"
                />
                Mark as HQ office
              </label>

              <div className="space-y-4 rounded-[var(--radius-lg)] border border-[color:var(--border-soft)] px-4 py-4">
                <div>
                  <p className="text-sm font-semibold text-slate-900">Direct work schedule</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    Assign a work schedule if this office follows a different schedule from the tenant default.
                  </p>
                </div>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Work schedule
                  <select
                    value={formState.workScheduleId}
                    onChange={(event) => {
                      updateForm('workScheduleId', event.target.value);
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
                                        value={formState.workScheduleEffectiveFrom}
                    onChange={(event) => {
                      updateForm('workScheduleEffectiveFrom', event.target.value);
                    }}
                    className="control-input"
                  />
                </label>
                {editingOfficeId && formState.workScheduleId ? (
                  <button
                    type="button"
                    onClick={() => {
                      removeAssignment(editingOfficeId);
                    }}
                    className="btn-secondary"
                  >
                    Remove direct assignment
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={saveOffice}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : editingOfficeId ? 'Update office' : 'Create office'}
                </button>
                <button type="button" onClick={resetForm} className="btn-secondary">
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
