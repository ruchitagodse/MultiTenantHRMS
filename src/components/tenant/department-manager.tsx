'use client';

import { useEffect, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { getTimezoneOptions } from '@/shared/config/timezones';

type Department = {
  id: string;
  tenantId: string;
  name: string;
  code: string | null;
  timezone: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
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

export function DepartmentManager() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [timezone, setTimezone] = useState('Asia/Calcutta');
  const [timezoneOptions] = useState<string[]>(() => getTimezoneOptions());
  const [search, setSearch] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadDepartments = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ departments: Department[] }>(
          '/api/tenant/departments'
        );
        setDepartments(response.departments);
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load departments'
        );
      }
    });
  };

  useEffect(() => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ departments: Department[] }>(
          '/api/tenant/departments'
        );
        setDepartments(response.departments);
      } catch (loadError) {
        setError(
          loadError instanceof Error ? loadError.message : 'Unable to load departments'
        );
      }
    });
  }, []);

  const activeDepartments = departments.filter((department) => department.status === 'active');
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
    setTimezone('Asia/Calcutta');
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setEditingId(null);
    setName('');
    setCode('');
    setTimezone('Asia/Calcutta');
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const submitDepartment = () => {
    setError(null);
    setStatusMessage(null);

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
          setStatusMessage('Department updated.');
        } else {
          await requestJson<{ department: Department }>('/api/tenant/departments', {
            method: 'POST',
            body: JSON.stringify({
              name,
              code,
              timezone
            })
          });
          setStatusMessage('Department created.');
        }

        resetForm();
        loadDepartments();
      } catch (submitError) {
        setError(
          submitError instanceof Error ? submitError.message : 'Unable to save department'
        );
      }
    });
  };

  const startEdit = (department: Department) => {
    setEditingId(department.id);
    setName(department.name);
    setCode(department.code ?? '');
    setTimezone(department.timezone);
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const archiveItem = (department: Department) => {
    setError(null);
    setStatusMessage(null);

    startTransition(async () => {
      try {
        await requestJson<{ department: Department }>(
          `/api/tenant/departments/${department.id}`,
          {
            method: 'DELETE'
          }
        );
        setStatusMessage(`Department "${department.name}" archived.`);
        if (editingId === department.id) {
          resetForm();
        }
        loadDepartments();
      } catch (archiveError) {
        setError(
          archiveError instanceof Error ? archiveError.message : 'Unable to archive department'
        );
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
          label="Archived"
          value={departments.length - activeDepartments.length}
          hint="Archived departments stay readable for history."
          tone="neutral"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={loadDepartments} className="btn-secondary">
          Refresh
        </button>
        <button type="button" onClick={openCreateDrawer} className="btn-primary">
          Add New
        </button>
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Department listing">
        <div className="space-y-4">
          <div className="flex justify-end">
            <div className="control-input min-w-[16rem]">
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                className="w-full bg-transparent text-sm text-[color:var(--text)] outline-none"
                placeholder="Search department"
              />
            </div>
          </div>

          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[1.2fr_0.8fr_1fr_0.7fr_0.8fr]">
              <span>Department</span>
              <span>Code</span>
              <span>Timezone</span>
              <span>Status</span>
              <span>Action</span>
            </div>

            {visibleDepartments.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No departments match the current search.
              </div>
            ) : (
              visibleDepartments.map((department) => (
                <div
                  key={department.id}
                  className="table-grid-row lg:grid-cols-[1.2fr_0.8fr_1fr_0.7fr_0.8fr]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{department.name}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      Updated {new Date(department.updatedAt).toLocaleDateString()}
                    </p>
                  </div>
                  <p className="text-sm text-slate-700">{department.code ?? 'Not set'}</p>
                  <p className="text-sm text-slate-700">{department.timezone}</p>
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
                      onClick={() => startEdit(department)}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      Edit
                    </button>
                    {department.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => archiveItem(department)}
                        className="btn-accent !rounded-full !px-4 !py-2"
                      >
                        Archive
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close department drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Department editor</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingId ? 'Update department' : 'Add new department'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Keep codes optional, but consistent when used. This settings pass keeps the
                  department source of truth inside configuration.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Department name</FormLabel>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  className="control-input"
                  placeholder="Human Resources"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Department code
                <input
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  className="control-input"
                  placeholder="HR"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Timezone</FormLabel>
                <select
                  value={timezone}
                  onChange={(event) => setTimezone(event.target.value)}
                  className="control-input"
                >
                  {timezoneOptions.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={submitDepartment}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending
                    ? 'Saving...'
                    : editingId
                      ? 'Update department'
                      : 'Create department'}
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
