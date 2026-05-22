'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type DepartmentOption = {
  id: string;
  name: string;
};

type Holiday = {
  id: string;
  tenantId: string;
  name: string;
  holidayDate: string | Date;
  holidayDateKey: string;
  scope: 'tenant' | 'department';
  departmentId: string | null;
  departmentName: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
};

type HolidayFormState = {
  name: string;
  holidayDate: string;
  scope: 'tenant' | 'department';
  departmentId: string;
};

type HolidayManagerInitialData = {
  holidays: Holiday[];
  departments: DepartmentOption[];
};

const DEFAULT_FORM_STATE: HolidayFormState = {
  name: '',
  holidayDate: new Date().toISOString().slice(0, 10),
  scope: 'tenant',
  departmentId: ''
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {})
    }
  });
  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(data?.error?.message ?? 'Request failed');
  }

  return data as T;
};

const formatScopeLabel = (scope: Holiday['scope']) =>
  scope === 'tenant' ? 'Tenant-wide' : 'Department';

export function HolidayManager({ initialData }: { initialData?: HolidayManagerInitialData | null }) {
  const [holidays, setHolidays] = useState<Holiday[]>(initialData?.holidays ?? []);
  const [departments, setDepartments] = useState<DepartmentOption[]>(
    initialData?.departments ?? []
  );
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingHolidayId, setEditingHolidayId] = useState<string | null>(null);
  const [formState, setFormState] = useState<HolidayFormState>(DEFAULT_FORM_STATE);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadHolidays = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{
          holidays: Holiday[];
          departments: DepartmentOption[];
        }>('/api/tenant/holidays');
        setHolidays(response.holidays);
        setDepartments(response.departments);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load holidays');
      }
    });
  };

  useEffect(() => {
    if (initialData) {
      setHolidays(initialData.holidays);
      setDepartments(initialData.departments);
      return;
    }

    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{
          holidays: Holiday[];
          departments: DepartmentOption[];
        }>('/api/tenant/holidays');
        setHolidays(response.holidays);
        setDepartments(response.departments);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load holidays');
      }
    });
  }, [initialData]);

  const visibleHolidays = useMemo(() => {
    if (!search.trim()) {
      return holidays;
    }

    const term = search.trim().toLowerCase();
    return holidays.filter((holiday) => {
      const departmentMatch = holiday.departmentName?.toLowerCase().includes(term) ?? false;
      return (
        holiday.name.toLowerCase().includes(term) ||
        holiday.holidayDateKey.includes(term) ||
        departmentMatch
      );
    });
  }, [holidays, search]);

  const resetForm = () => {
    setEditingHolidayId(null);
    setFormState(DEFAULT_FORM_STATE);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setEditingHolidayId(null);
    setFormState(DEFAULT_FORM_STATE);
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const startEdit = (holiday: Holiday) => {
    setEditingHolidayId(holiday.id);
    setFormState({
      name: holiday.name,
      holidayDate: holiday.holidayDateKey,
      scope: holiday.scope,
      departmentId: holiday.departmentId ?? ''
    });
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const saveHoliday = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const payload = {
          name: formState.name,
          holidayDate: formState.holidayDate,
          scope: formState.scope,
          departmentId: formState.scope === 'department' ? formState.departmentId || null : null
        };

        if (editingHolidayId) {
          await requestJson<{ holiday: Holiday }>(`/api/tenant/holidays/${editingHolidayId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Holiday updated.');
        } else {
          await requestJson<{ holiday: Holiday }>('/api/tenant/holidays', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Holiday created.');
        }

        resetForm();
        loadHolidays();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save holiday');
      }
    });
  };

  const removeHoliday = (holiday: Holiday) => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ holiday: Holiday }>(`/api/tenant/holidays/${holiday.id}`, {
          method: 'DELETE'
        });
        setStatusMessage(`Holiday "${holiday.name}" deleted.`);
        if (editingHolidayId === holiday.id) {
          resetForm();
        }
        loadHolidays();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete holiday');
      }
    });
  };

  const tenantWideCount = holidays.filter((holiday) => holiday.scope === 'tenant').length;
  const nextHoliday =
    [...holidays]
      .filter((holiday) => holiday.holidayDateKey >= new Date().toISOString().slice(0, 10))
      .sort((left, right) => left.holidayDateKey.localeCompare(right.holidayDateKey))[0] ?? null;

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total holidays"
          value={holidays.length}
          hint="Tenant-wide and department-scoped holiday records."
          tone="brand"
        />
        <StatCard
          label="Tenant-wide"
          value={tenantWideCount}
          hint="Base holiday records that apply across the tenant."
          tone="success"
        />
        <StatCard
          label="Next holiday"
          value={nextHoliday ? `${nextHoliday.name} - ${nextHoliday.holidayDateKey}` : 'Not set'}
          hint="Nearest upcoming holiday based on the saved calendar."
          tone="neutral"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={loadHolidays} className="btn-secondary">
          Refresh
        </button>
        <button type="button" onClick={openCreateDrawer} className="btn-primary">
          Add holiday
        </button>
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Holiday list">
        <div className="space-y-4">
          <div className="flex justify-end">
            <div className="control-input min-w-[16rem]">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-full bg-transparent text-sm text-[color:var(--text)] outline-none"
                placeholder="Search holidays"
              />
            </div>
          </div>

          <div className="grid gap-4">
            {visibleHolidays.length === 0 ? (
              <div className="surface-muted px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No holidays match the current search.
              </div>
            ) : (
              visibleHolidays.map((holiday) => (
                <article key={holiday.id} className="surface-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-xl font-semibold text-slate-900">{holiday.name}</h3>
                        <span
                          className={
                            holiday.scope === 'tenant'
                              ? 'status-pill-brand'
                              : 'status-pill-success'
                          }
                        >
                          {formatScopeLabel(holiday.scope)}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        {holiday.departmentName
                          ? `${holiday.departmentName} - ${holiday.holidayDateKey}`
                          : holiday.holidayDateKey}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(holiday)}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => removeHoliday(holiday)}
                        className="btn-accent !rounded-full !px-4 !py-2"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close holiday drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Holiday details</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingHolidayId ? 'Update holiday' : 'Add holiday'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Add a holiday and choose whether it applies across the tenant or to a specific department.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Holiday name</FormLabel>
                <input
                  value={formState.name}
                  onChange={(event) =>
                    setFormState((current) => ({ ...current, name: event.target.value }))
                  }
                  className="control-input"
                  placeholder="Republic Day"
                />
              </label>

              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Holiday date</FormLabel>
                  <input
                    type="date"
                    value={formState.holidayDate}
                    onChange={(event) =>
                      setFormState((current) => ({
                        ...current,
                        holidayDate: event.target.value
                      }))
                    }
                    className="control-input"
                  />
                </label>

                <div className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Scope</FormLabel>
                  <div className="grid gap-3 md:grid-cols-2">
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((current) => ({
                          ...current,
                          scope: 'tenant',
                          departmentId: ''
                        }))
                      }
                      className={
                        formState.scope === 'tenant'
                          ? 'surface-card border-[color:var(--brand)] px-4 py-4 text-left'
                          : 'surface-muted px-4 py-4 text-left'
                      }
                    >
                      <p className="text-sm font-semibold text-slate-900">Tenant-wide</p>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        Applies to everyone unless a department rule overrides it.
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setFormState((current) => ({
                          ...current,
                          scope: 'department'
                        }))
                      }
                      className={
                        formState.scope === 'department'
                          ? 'surface-card border-[color:var(--brand)] px-4 py-4 text-left'
                          : 'surface-muted px-4 py-4 text-left'
                      }
                    >
                      <p className="text-sm font-semibold text-slate-900">Department</p>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        Applies only to employees mapped to a specific department.
                      </p>
                    </button>
                  </div>
                </div>
              </div>

              {formState.scope === 'department' ? (
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Department</FormLabel>
                  <select
                    value={formState.departmentId}
                    onChange={(event) =>
                      setFormState((current) => ({
                        ...current,
                        departmentId: event.target.value
                      }))
                    }
                    className="control-input"
                  >
                    <option value="">Select department</option>
                    {departments.map((department) => (
                      <option key={department.id} value={department.id}>
                        {department.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : null}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={saveHoliday}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : editingHolidayId ? 'Update holiday' : 'Create holiday'}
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

