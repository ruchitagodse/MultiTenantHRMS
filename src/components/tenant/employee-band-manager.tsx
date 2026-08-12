'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { ConfirmModal } from '@/components/ui/confirm-modal';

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

const BAND_PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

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
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('active');
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<(typeof BAND_PAGE_SIZE_OPTIONS)[number]>(10);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [viewingEmployeeBand, setViewingEmployeeBand] = useState<EmployeeBand | null>(null);
  const [editingEmployeeBandId, setEditingEmployeeBandId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [tableLoading, setTableLoading] = useState(false);
  const [archiveConfirmation, setArchiveConfirmation] = useState<EmployeeBand | null>(null);
  const [editCloseConfirmation, setEditCloseConfirmation] = useState(false);

  const loadEmployeeBands = () => {
    setTableLoading(true);
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ employeeBands: EmployeeBand[] }>('/api/tenant/employee-bands');
        setEmployeeBands(response.employeeBands);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load employee bands');
      } finally {
        setTableLoading(false);
      }
    });
  };

  const changePage = (nextPage: number) => {
    if (tableLoading || nextPage < 1 || nextPage > totalPages) {
      return;
    }

    setTableLoading(true);
    window.setTimeout(() => {
      setPage(nextPage);
      setTableLoading(false);
    }, 180);
  };

  useEffect(() => {
    if (initialEmployeeBands) {
      return;
    }

    loadEmployeeBands();
  }, [initialEmployeeBands]);

  const filteredEmployeeBands = useMemo(() => {
    const term = search.trim().toLowerCase();

    return employeeBands.filter((employeeBand) => {
      if (statusFilter !== 'all' && employeeBand.status !== statusFilter) {
        return false;
      }

      if (assignmentFilter === 'assigned' && employeeBand.employeeCount === 0) {
        return false;
      }

      if (assignmentFilter === 'unassigned' && employeeBand.employeeCount > 0) {
        return false;
      }

      if (!term) {
        return true;
      }

      return (
        employeeBand.code.toLowerCase().includes(term) ||
        employeeBand.name.toLowerCase().includes(term) ||
        (employeeBand.description ?? '').toLowerCase().includes(term)
      );
    });
  }, [assignmentFilter, employeeBands, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployeeBands.length / pageSize));
  const visibleEmployeeBands = filteredEmployeeBands.slice(
    (page - 1) * pageSize,
    page * pageSize
  );

  useEffect(() => {
    setPage(1);
  }, [assignmentFilter, pageSize, search, statusFilter]);

  const resetForm = () => {
    setEditingEmployeeBandId(null);
    setFormState(DEFAULT_FORM_STATE);
    setDrawerOpen(false);
  };

  const requestCloseForm = () => {
    setEditCloseConfirmation(true);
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

  const openViewDrawer = (employeeBand: EmployeeBand) => {
    setViewingEmployeeBand(employeeBand);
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
        <button type="button" onClick={loadEmployeeBands} className="btn-secondary" disabled={tableLoading}>
          {tableLoading ? 'Refreshing...' : 'Refresh'}
        </button>
        <button type="button" onClick={openCreateDrawer} className="btn-primary">
          Add employee band
        </button>
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Employee band list">
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Search bands
              <div className="control-input">
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
                className="w-full bg-transparent text-sm text-[color:var(--text)] outline-none"
                placeholder="Search employee bands"
              />
              </div>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Status
              <select
              value={statusFilter}
              onChange={(event) => {
                setStatusFilter(event.target.value as typeof statusFilter);
              }}
              className="control-input"
            >
              <option value="active">Active</option>
              <option value="all">All statuses</option>
              <option value="archived">Archived</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Assignment state
              <select
              value={assignmentFilter}
              onChange={(event) => {
                setAssignmentFilter(event.target.value as typeof assignmentFilter);
              }}
              className="control-input"
            >
              <option value="all">All assignment states</option>
              <option value="assigned">Has employees</option>
              <option value="unassigned">No employees</option>
              </select>
            </label>
            <div className="flex items-end">
              <button
                type="button"
                className="btn-secondary h-[48px] w-full"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('active');
                  setAssignmentFilter('all');
                }}
              >
                Reset filters
              </button>
            </div>
          </div>

          <div className="table-shell relative">
            {tableLoading ? (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 backdrop-blur-[1px]">
                <span className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-sm">
                  Loading employee bands...
                </span>
              </div>
            ) : null}
            <table className={`w-full min-w-[960px] table-fixed text-sm transition-opacity ${tableLoading ? 'opacity-40' : 'opacity-100'}`}>
              <colgroup>
                <col className="w-[12%]" />
                <col className="w-[43%]" />
                <col className="w-[12%]" />
                <col className="w-[13%]" />
                <col className="w-[20%]" />
              </colgroup>
              <thead>
                <tr>
                  <th className="px-5 py-3 text-left font-semibold">Code</th>
                  <th className="px-5 py-3 text-left font-semibold">Band</th>
                  <th className="px-5 py-3 text-left font-semibold">Employees</th>
                  <th className="px-5 py-3 text-left font-semibold">Status</th>
                  <th className="px-5 py-3 text-left font-semibold">Action</th>
                </tr>
              </thead>
              <tbody>
                {visibleEmployeeBands.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                      No employee bands match the current search.
                    </td>
                  </tr>
                ) : (
                  visibleEmployeeBands.map((employeeBand) => (
                    <tr key={employeeBand.id} className="border-t border-[color:var(--border)]">
                      <td className="px-5 py-4 align-middle font-semibold text-slate-900">
                        {employeeBand.code}
                      </td>
                      <td className="min-w-0 px-5 py-4 align-middle">
                        <p className="font-semibold text-slate-900">{employeeBand.name}</p>
                        <p className="mt-1 text-[color:var(--text-muted)]">
                          {employeeBand.description ?? 'No description'}
                        </p>
                        {employeeBand.minSalary !== null || employeeBand.maxSalary !== null ? (
                          <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                            Salary guidance: {employeeBand.minSalary ?? '...'} to {employeeBand.maxSalary ?? '...'}
                          </p>
                        ) : null}
                        {employeeBand.minExperienceYears !== null || employeeBand.maxExperienceYears !== null ? (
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
                      </td>
                      <td className="px-5 py-4 text-center   text-slate-700">{employeeBand.employeeCount}</td>
                      <td className="px-5 py-4 align-middle">
                        <span className={employeeBand.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>
                          {employeeBand.status}
                        </span>
                      </td>
                      <td className="px-5 py-4 align-middle">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              openViewDrawer(employeeBand);
                            }}
                            className="btn-secondary !rounded-full !px-4 !py-2"
                          >
                            View
                          </button>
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
                                setArchiveConfirmation(employeeBand);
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
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="text-sm text-[color:var(--text-muted)]">
              Showing {filteredEmployeeBands.length === 0 ? 0 : (page - 1) * pageSize + 1}
              {' '}to {Math.min(page * pageSize, filteredEmployeeBands.length)} of {filteredEmployeeBands.length} bands
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm text-[color:var(--text-muted)]">
                Per page
                <select
                  value={pageSize}
                  onChange={(event) => {
                    const nextPageSize = Number(event.target.value) as (typeof BAND_PAGE_SIZE_OPTIONS)[number];
                    setTableLoading(true);
                    window.setTimeout(() => {
                      setPageSize(nextPageSize);
                      setPage(1);
                      setTableLoading(false);
                    }, 180);
                  }}
                  className="control-input !w-auto !rounded-xl !px-3 !py-2"
                >
                  {BAND_PAGE_SIZE_OPTIONS.map((option) => (
                    <option key={option} value={option}>{option}</option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="btn-secondary !px-3 !py-2"
                disabled={page <= 1 || tableLoading}
                onClick={() => changePage(page - 1)}
              >
                Previous
              </button>
              <span className="text-sm font-medium text-slate-700">Page {page} of {totalPages}</span>
              <button
                type="button"
                className="btn-secondary !px-3 !py-2"
                disabled={page >= totalPages || tableLoading}
                onClick={() => changePage(page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close employee band editor"
            className="app-drawer-backdrop"
            onClick={requestCloseForm}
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
      {viewingEmployeeBand ? (
        <>
          <button
            type="button"
            aria-label="Close employee band overview"
            className="app-drawer-backdrop"
            onClick={() => setViewingEmployeeBand(null)}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Employee band overview</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {viewingEmployeeBand.name}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Read-only details for this employee band.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewingEmployeeBand(null)}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-6">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[color:var(--border)] bg-slate-50/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">Band code</p>
                  <p className="mt-2 text-lg font-semibold text-slate-900">{viewingEmployeeBand.code}</p>
                </div>
                <div className="rounded-2xl border border-[color:var(--border)] bg-slate-50/70 p-4">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">Current status</p>
                  <p className="mt-2">
                    <span className={viewingEmployeeBand.status === 'active' ? 'status-pill-success' : 'status-pill-neutral'}>
                      {viewingEmployeeBand.status === 'active' ? 'Active' : 'Archived'}
                    </span>
                  </p>
                </div>
              </div>

              <section className="rounded-2xl border border-[color:var(--border)] p-5">
                <h3 className="text-base font-semibold text-slate-900">Overview</h3>
                <dl className="mt-4 space-y-4 text-sm">
                  <div>
                    <dt className="text-[color:var(--text-soft)]">Description</dt>
                    <dd className="mt-1 leading-6 text-slate-700">{viewingEmployeeBand.description ?? 'No description provided.'}</dd>
                  </div>
                  <div>
                    <dt className="text-[color:var(--text-soft)]">Employees assigned</dt>
                    <dd className="mt-1 font-semibold text-slate-900">{viewingEmployeeBand.employeeCount}</dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-2xl border border-[color:var(--border)] p-5">
                <h3 className="text-base font-semibold text-slate-900">Compensation and experience guidance</h3>
                <dl className="mt-4 grid gap-4 sm:grid-cols-2 text-sm">
                  <div>
                    <dt className="text-[color:var(--text-soft)]">Salary range</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {viewingEmployeeBand.minSalary ?? 'Not set'} to {viewingEmployeeBand.maxSalary ?? 'Not set'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[color:var(--text-soft)]">Experience range</dt>
                    <dd className="mt-1 font-medium text-slate-900">
                      {viewingEmployeeBand.minExperienceYears ?? 'Not set'} to {viewingEmployeeBand.maxExperienceYears ?? 'Not set'} years
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-2xl border border-[color:var(--border)] p-5">
                <h3 className="text-base font-semibold text-slate-900">Grade and policy notes</h3>
                <dl className="mt-4 space-y-4 text-sm">
                  <div>
                    <dt className="text-[color:var(--text-soft)]">Grade</dt>
                    <dd className="mt-1 text-slate-700">
                      {[viewingEmployeeBand.gradeCode, viewingEmployeeBand.gradeName].filter(Boolean).join(' - ') || 'Not set'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[color:var(--text-soft)]">Policy notes</dt>
                    <dd className="mt-1 whitespace-pre-wrap leading-6 text-slate-700">{viewingEmployeeBand.policyNotes ?? 'No policy notes provided.'}</dd>
                  </div>
                </dl>
              </section>
            </div>
          </aside>
        </>
      ) : null}
      <ConfirmModal
        open={archiveConfirmation !== null}
        title="Archive employee band?"
        message={
          archiveConfirmation
            ? `Are you sure you want to archive "${archiveConfirmation.name}"? It will no longer be available for new employee assignments.`
            : ''
        }
        confirmLabel="Archive"
        confirmButtonClassName="btn-accent"
        pending={pending}
        onCancel={() => setArchiveConfirmation(null)}
        onConfirm={() => {
          if (archiveConfirmation) {
            const band = archiveConfirmation;
            setArchiveConfirmation(null);
            setEmployeeBandStatus(band, 'archived');
          }
        }}
      />
      <ConfirmModal
        open={editCloseConfirmation}
        title="Discard employee band changes?"
        message="Any unsaved changes in the edit form will be lost. Do you want to close the drawer?"
        confirmLabel="Discard changes"
        confirmButtonClassName="btn-danger"
        onCancel={() => setEditCloseConfirmation(false)}
        onConfirm={() => {
          setEditCloseConfirmation(false);
          resetForm();
        }}
      />
    </div>
  );
}
