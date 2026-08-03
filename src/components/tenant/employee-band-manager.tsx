'use client';

import { useEffect, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type EmployeeBand = {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  description: string | null;
  status: 'active' | 'archived';
  minSalary: number | null;
  maxSalary: number | null;
  minExperienceYears: number | null;
  maxExperienceYears: number | null;
  gradeCode: string | null;
  gradeName: string | null;
  policyNotes: string | null;
  employeeCount: number;
  createdAt: string | Date;
  updatedAt: string | Date;
};

type EmployeeBandFormState = {
  code: string;
  name: string;
  description: string;
  status: EmployeeBand['status'];
  minSalary: string;
  maxSalary: string;
  minExperienceYears: string;
  maxExperienceYears: string;
  gradeCode: string;
  gradeName: string;
  policyNotes: string;
};

const DEFAULT_FORM_STATE: EmployeeBandFormState = {
  code: '',
  name: '',
  description: '',
  status: 'active',
  minSalary: '',
  maxSalary: '',
  minExperienceYears: '',
  maxExperienceYears: '',
  gradeCode: '',
  gradeName: '',
  policyNotes: ''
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

export function EmployeeBandManager({ initialEmployeeBands }: { initialEmployeeBands?: EmployeeBand[] }) {
  const [employeeBands, setEmployeeBands] = useState<EmployeeBand[]>(initialEmployeeBands ?? []);
  const [search, setSearch] = useState('');
  const [formState, setFormState] = useState<EmployeeBandFormState>(DEFAULT_FORM_STATE);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingEmployeeBandId, setEditingEmployeeBandId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadEmployeeBands = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ employeeBands: EmployeeBand[] }>('/api/tenant/employee-bands');
        setEmployeeBands(response.employeeBands);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load employee bands');
      }
    });
  };

  useEffect(() => {
    if (initialEmployeeBands) {
      return;
    }

    loadEmployeeBands();
  }, [initialEmployeeBands]);

  const visibleEmployeeBands = employeeBands.filter((employeeBand) => {
    if (!search.trim()) {
      return true;
    }

    const term = search.trim().toLowerCase();
    return (
      employeeBand.code.toLowerCase().includes(term) ||
      employeeBand.name.toLowerCase().includes(term) ||
      (employeeBand.description ?? '').toLowerCase().includes(term)
    );
  });

  const resetForm = () => {
    setEditingEmployeeBandId(null);
    setFormState(DEFAULT_FORM_STATE);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setEditingEmployeeBandId(null);
    setFormState(DEFAULT_FORM_STATE);
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const startEdit = (employeeBand: EmployeeBand) => {
    setEditingEmployeeBandId(employeeBand.id);
    setFormState({
      code: employeeBand.code,
      name: employeeBand.name,
      description: employeeBand.description ?? '',
      status: employeeBand.status,
      minSalary: employeeBand.minSalary?.toString() ?? '',
      maxSalary: employeeBand.maxSalary?.toString() ?? '',
      minExperienceYears: employeeBand.minExperienceYears?.toString() ?? '',
      maxExperienceYears: employeeBand.maxExperienceYears?.toString() ?? '',
      gradeCode: employeeBand.gradeCode ?? '',
      gradeName: employeeBand.gradeName ?? '',
      policyNotes: employeeBand.policyNotes ?? ''
    });
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const saveEmployeeBand = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const payload = {
          code: formState.code,
          name: formState.name,
          description: formState.description || null,
          status: formState.status,
          minSalary: formState.minSalary ? Number(formState.minSalary) : null,
          maxSalary: formState.maxSalary ? Number(formState.maxSalary) : null,
          minExperienceYears: formState.minExperienceYears
            ? Number(formState.minExperienceYears)
            : null,
          maxExperienceYears: formState.maxExperienceYears
            ? Number(formState.maxExperienceYears)
            : null,
          gradeCode: formState.gradeCode || null,
          gradeName: formState.gradeName || null,
          policyNotes: formState.policyNotes || null
        };

        if (editingEmployeeBandId) {
          await requestJson<{ employeeBand: EmployeeBand }>(
            `/api/tenant/employee-bands/${editingEmployeeBandId}`,
            {
              method: 'PATCH',
              body: JSON.stringify(payload)
            }
          );
          setStatusMessage('Employee band updated.');
        } else {
          await requestJson<{ employeeBand: EmployeeBand }>('/api/tenant/employee-bands', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Employee band created.');
        }

        resetForm();
        loadEmployeeBands();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save employee band');
      }
    });
  };

  const setEmployeeBandStatus = (employeeBand: EmployeeBand, nextStatus: EmployeeBand['status']) => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ employeeBand: EmployeeBand }>(`/api/tenant/employee-bands/${employeeBand.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus
          })
        });
        setStatusMessage(
          `Employee band "${employeeBand.name}" ${nextStatus === 'active' ? 'activated' : 'archived'}.`
        );
        loadEmployeeBands();
      } catch (statusUpdateError) {
        setError(
          statusUpdateError instanceof Error
            ? statusUpdateError.message
            : 'Unable to update employee band status'
        );
      }
    });
  };

  const activeBands = employeeBands.filter((employeeBand) => employeeBand.status === 'active');
  const totalAssignments = employeeBands.reduce((sum, employeeBand) => sum + employeeBand.employeeCount, 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total bands"
          value={employeeBands.length}
          hint="All reusable employee-band records in this tenant."
          tone="brand"
        />
        <StatCard
          label="Active"
          value={activeBands.length}
          hint="Bands currently available to assign."
          tone="success"
        />
        <StatCard
          label="Employee assignments"
          value={totalAssignments}
          hint="Employees currently linked to these bands."
          tone="neutral"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={loadEmployeeBands} className="btn-secondary">
          Refresh
        </button>
        <button type="button" onClick={openCreateDrawer} className="btn-primary">
          Add employee band
        </button>
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Employee band list">
        <div className="space-y-4">
          <div className="flex justify-end">
            <div className="control-input min-w-[16rem]">
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
                className="w-full bg-transparent text-sm text-[color:var(--text)] outline-none"
                placeholder="Search employee bands"
              />
            </div>
          </div>

          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[0.8fr_1.2fr_0.8fr_0.7fr_0.8fr]">
              <span>Code</span>
              <span>Band</span>
              <span>Employees</span>
              <span>Status</span>
              <span>Action</span>
            </div>

            {visibleEmployeeBands.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No employee bands match the current search.
              </div>
            ) : (
              visibleEmployeeBands.map((employeeBand) => (
                <div
                  key={employeeBand.id}
                  className="table-grid-row lg:grid-cols-[0.8fr_1.2fr_0.8fr_0.7fr_0.8fr]"
                >
                  <p className="text-sm font-semibold text-slate-900">{employeeBand.code}</p>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{employeeBand.name}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                      {employeeBand.description ?? 'No description'}
                    </p>
                    {employeeBand.minSalary !== null || employeeBand.maxSalary !== null ? (
                      <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                        Salary guidance: {employeeBand.minSalary ?? '...'} to {employeeBand.maxSalary ?? '...'}
                      </p>
                    ) : null}
                    {employeeBand.minExperienceYears !== null ||
                    employeeBand.maxExperienceYears !== null ? (
                      <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                        Experience guidance: {employeeBand.minExperienceYears ?? '...'} to{' '}
                        {employeeBand.maxExperienceYears ?? '...'} years
                      </p>
                    ) : null}
                    {employeeBand.gradeCode || employeeBand.gradeName ? (
                      <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                        Grade: {[employeeBand.gradeCode, employeeBand.gradeName].filter(Boolean).join(' - ')}
                      </p>
                    ) : null}
                  </div>
                  <p className="text-sm text-slate-700">{employeeBand.employeeCount}</p>
                  <div>
                    <span
                      className={
                        employeeBand.status === 'active'
                          ? 'status-pill-success'
                          : 'status-pill-neutral'
                      }
                    >
                      {employeeBand.status}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        startEdit(employeeBand);
                      }}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                    >
                      Edit
                    </button>
                    {employeeBand.status === 'active' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEmployeeBandStatus(employeeBand, 'archived');
                        }}
                        className="btn-accent !rounded-full !px-4 !py-2"
                      >
                        Archive
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEmployeeBandStatus(employeeBand, 'active');
                        }}
                        className="btn-secondary !rounded-full !px-4 !py-2"
                      >
                        Activate
                      </button>
                    )}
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
            aria-label="Close employee band drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Employee band details</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingEmployeeBandId ? 'Update employee band' : 'Add employee band'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Create reusable employee bands with salary, experience, grade, and HR reference guidance.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Band code</FormLabel>
                  <input
                    value={formState.code}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, code: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="B1"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  <FormLabel required>Band name</FormLabel>
                  <input
                    value={formState.name}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, name: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="Band One"
                  />
                </label>
              </div>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Description
                <textarea
                  value={formState.description}
                  onChange={(event) => {
                    setFormState((current) => ({ ...current, description: event.target.value }));
                  }}
                  className="control-textarea"
                  placeholder="Optional description for internal reference"
                />
              </label>
              <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-slate-50/70 p-4">
                <p className="text-sm font-semibold text-slate-900">Level and experience guidance</p>
                <p className="mt-1 text-xs leading-6 text-[color:var(--text-muted)]">
                  Add optional experience and grade information so HR can classify this band more clearly.
                </p>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Minimum experience (years)
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={formState.minExperienceYears}
                      onChange={(event) => {
                        setFormState((current) => ({
                          ...current,
                          minExperienceYears: event.target.value
                        }));
                      }}
                      className="control-input"
                      placeholder="e.g. 2"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Maximum experience (years)
                    <input
                      type="number"
                      min="0"
                      step="0.1"
                      value={formState.maxExperienceYears}
                      onChange={(event) => {
                        setFormState((current) => ({
                          ...current,
                          maxExperienceYears: event.target.value
                        }));
                      }}
                      className="control-input"
                      placeholder="e.g. 5"
                    />
                  </label>
                </div>
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Grade code
                    <input
                      value={formState.gradeCode}
                      onChange={(event) => {
                        setFormState((current) => ({ ...current, gradeCode: event.target.value }));
                      }}
                      className="control-input"
                      placeholder="e.g. G5"
                    />
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Grade name
                    <input
                      value={formState.gradeName}
                      onChange={(event) => {
                        setFormState((current) => ({ ...current, gradeName: event.target.value }));
                      }}
                      className="control-input"
                      placeholder="e.g. Senior Executive"
                    />
                  </label>
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Minimum salary guidance
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formState.minSalary}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, minSalary: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="e.g. 25000"
                  />
                </label>
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Maximum salary guidance
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={formState.maxSalary}
                    onChange={(event) => {
                      setFormState((current) => ({ ...current, maxSalary: event.target.value }));
                    }}
                    className="control-input"
                    placeholder="e.g. 40000"
                  />
                </label>
              </div>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Policy notes
                <textarea
                  value={formState.policyNotes}
                  onChange={(event) => {
                    setFormState((current) => ({ ...current, policyNotes: event.target.value }));
                  }}
                  className="control-textarea"
                  placeholder="Optional HR/admin notes about this band"
                />
              </label>
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Status
                <select
                  value={formState.status}
                  onChange={(event) => {
                    setFormState((current) => ({
                      ...current,
                      status: event.target.value as EmployeeBand['status']
                    }));
                  }}
                  className="control-input"
                >
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={saveEmployeeBand}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending
                    ? 'Saving...'
                    : editingEmployeeBandId
                      ? 'Update employee band'
                      : 'Create employee band'}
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
