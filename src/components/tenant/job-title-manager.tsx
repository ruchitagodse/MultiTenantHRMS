'use client';

import { useEffect, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type JobTitle = {
  id: string;
  tenantId: string;
  title: string;
  description: string | null;
  status: 'active' | 'archived';
  employeeCount: number;
  createdAt: string | Date;
  updatedAt: string | Date;
};

type JobTitleFormState = {
  title: string;
  description: string;
  status: JobTitle['status'];
};

const DEFAULT_FORM_STATE: JobTitleFormState = {
  title: '',
  description: '',
  status: 'active'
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

export function JobTitleManager({ initialJobTitles }: { initialJobTitles?: JobTitle[] }) {
  const [jobTitles, setJobTitles] = useState<JobTitle[]>(initialJobTitles ?? []);
  const [search, setSearch] = useState('');
  const [formState, setFormState] = useState<JobTitleFormState>(DEFAULT_FORM_STATE);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingJobTitleId, setEditingJobTitleId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadJobTitles = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ jobTitles: JobTitle[] }>('/api/tenant/job-titles');
        setJobTitles(response.jobTitles);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load job titles');
      }
    });
  };

  useEffect(() => {
    if (initialJobTitles) {
      return;
    }

    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ jobTitles: JobTitle[] }>('/api/tenant/job-titles');
        setJobTitles(response.jobTitles);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load job titles');
      }
    });
  }, [initialJobTitles]);

  const visibleJobTitles = jobTitles.filter((jobTitle) => {
    if (!search.trim()) {
      return true;
    }

    const term = search.trim().toLowerCase();
    return (
      jobTitle.title.toLowerCase().includes(term) ||
      (jobTitle.description ?? '').toLowerCase().includes(term)
    );
  });

  const resetForm = () => {
    setEditingJobTitleId(null);
    setFormState(DEFAULT_FORM_STATE);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setEditingJobTitleId(null);
    setFormState(DEFAULT_FORM_STATE);
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const startEdit = (jobTitle: JobTitle) => {
    setEditingJobTitleId(jobTitle.id);
    setFormState({
      title: jobTitle.title,
      description: jobTitle.description ?? '',
      status: jobTitle.status
    });
    setStatusMessage(null);
    setError(null);
    setDrawerOpen(true);
  };

  const saveJobTitle = () => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        const payload = {
          title: formState.title,
          description: formState.description || null,
          status: formState.status
        };

        if (editingJobTitleId) {
          await requestJson<{ jobTitle: JobTitle }>(`/api/tenant/job-titles/${editingJobTitleId}`, {
            method: 'PATCH',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Job title updated.');
        } else {
          await requestJson<{ jobTitle: JobTitle }>('/api/tenant/job-titles', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          setStatusMessage('Job title created.');
        }

        resetForm();
        loadJobTitles();
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : 'Unable to save job title');
      }
    });
  };

  const setJobTitleStatus = (jobTitle: JobTitle, nextStatus: JobTitle['status']) => {
    setStatusMessage(null);
    setError(null);

    startTransition(async () => {
      try {
        await requestJson<{ jobTitle: JobTitle }>(`/api/tenant/job-titles/${jobTitle.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: nextStatus
          })
        });
        setStatusMessage(
          `Job title "${jobTitle.title}" ${nextStatus === 'active' ? 'activated' : 'archived'}.`
        );
        if (editingJobTitleId === jobTitle.id) {
          setFormState((current) => ({
            ...current,
            status: nextStatus
          }));
        }
        loadJobTitles();
      } catch (statusUpdateError) {
        setError(
          statusUpdateError instanceof Error
            ? statusUpdateError.message
            : 'Unable to update job title status'
        );
      }
    });
  };

  const activeTitles = jobTitles.filter((jobTitle) => jobTitle.status === 'active');
  const totalAssignments = jobTitles.reduce((sum, jobTitle) => sum + jobTitle.employeeCount, 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total titles"
          value={jobTitles.length}
          hint="All reusable job-title records in this tenant."
          tone="brand"
        />
        <StatCard
          label="Active"
          value={activeTitles.length}
          hint="Job titles currently available to use."
          tone="success"
        />
        <StatCard
          label="Employee assignments"
          value={totalAssignments}
          hint="Employees currently assigned to these job titles."
          tone="neutral"
        />
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={loadJobTitles} className="btn-secondary">
          Refresh
        </button>
        <button type="button" onClick={openCreateDrawer} className="btn-primary">
          Add job title
        </button>
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard title="Job title list">
        <div className="space-y-4">
          <div className="flex justify-end">
            <div className="control-input min-w-[16rem]">
              <input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
                className="w-full bg-transparent text-sm text-[color:var(--text)] outline-none"
                placeholder="Search job titles"
              />
            </div>
          </div>

          <div className="table-shell">
          <div className="table-grid-header lg:grid-cols-[1.4fr_0.7fr_0.7fr_0.8fr]">
            <span>Job title</span>
            <span>Employees</span>
            <span>Status</span>
            <span>Action</span>
          </div>

          {visibleJobTitles.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No job titles match the current search.
            </div>
          ) : (
            visibleJobTitles.map((jobTitle) => (
              <div
                key={jobTitle.id}
                className="table-grid-row lg:grid-cols-[1.4fr_0.7fr_0.7fr_0.8fr]"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">{jobTitle.title}</p>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                    {jobTitle.description ?? 'No description'}
                  </p>
                </div>
                <p className="text-sm text-slate-700">{jobTitle.employeeCount}</p>
                <div>
                  <span
                    className={
                      jobTitle.status === 'active'
                        ? 'status-pill-success'
                        : 'status-pill-neutral'
                    }
                  >
                    {jobTitle.status}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      startEdit(jobTitle);
                    }}
                    className="btn-secondary !rounded-full !px-4 !py-2"
                  >
                    Edit
                  </button>
                  {jobTitle.status === 'active' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setJobTitleStatus(jobTitle, 'archived');
                      }}
                      className="btn-accent !rounded-full !px-4 !py-2"
                    >
                      Archive
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setJobTitleStatus(jobTitle, 'active');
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
            aria-label="Close job title drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Job title details</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingJobTitleId ? 'Update job title' : 'Add job title'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Add a reusable job title and an optional description for internal reference.
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel required>Job title</FormLabel>
                <input
                  value={formState.title}
                  onChange={(event) => {
                    setFormState((current) => ({ ...current, title: event.target.value }));
                  }}
                  className="control-input"
                  placeholder="Senior UI Designer"
                />
              </label>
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
              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                Status
                <select
                  value={formState.status}
                  onChange={(event) => {
                    setFormState((current) => ({
                      ...current,
                      status: event.target.value as JobTitle['status']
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
                  onClick={saveJobTitle}
                  disabled={pending}
                  className="btn-primary"
                >
                  {pending ? 'Saving...' : editingJobTitleId ? 'Update job title' : 'Create job title'}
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
