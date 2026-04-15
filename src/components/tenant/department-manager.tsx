'use client';

import { useEffect, useState, useTransition } from 'react';
import { InfoCard, PageHeader, SectionCard, SplitPanel } from '@/components/ui/workspace-primitives';

type Department = {
  id: string;
  tenantId: string;
  name: string;
  code: string | null;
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
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadDepartments = () => {
    setError(null);
    startTransition(async () => {
      try {
        const response = await requestJson<{ departments: Department[] }>(
          '/api/tenant/departments'
        );
        setDepartments(response.departments);
      } catch (loadError) {
        setError(
          loadError instanceof Error
            ? loadError.message
            : 'Unable to load departments'
        );
      }
    });
  };

  useEffect(() => {
    loadDepartments();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCode('');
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
                code
              })
            }
          );
          setStatusMessage('Department updated.');
        } else {
          await requestJson<{ department: Department }>('/api/tenant/departments', {
            method: 'POST',
            body: JSON.stringify({
              name,
              code
            })
          });
          setStatusMessage('Department created.');
        }

        resetForm();
        loadDepartments();
      } catch (submitError) {
        setError(
          submitError instanceof Error
            ? submitError.message
            : 'Unable to save department'
        );
      }
    });
  };

  const startEdit = (department: Department) => {
    setEditingId(department.id);
    setName(department.name);
    setCode(department.code ?? '');
    setStatusMessage(null);
    setError(null);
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
          archiveError instanceof Error
            ? archiveError.message
            : 'Unable to archive department'
        );
      }
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        label="Organization structure"
        title="Departments"
        subtitle="This page now uses the management pattern: a clean list-first layout with the create or edit surface kept visible in the same workspace."
        actions={
          <button type="button" onClick={loadDepartments} className="btn-secondary">
            Refresh list
          </button>
        }
      />

      <SplitPanel
        main={
          <SectionCard
            label="Department list"
            title="Current tenant departments"
            description="Active departments are available for downstream employee assignment. Archived departments remain visible for history and reporting continuity."
          >
            <div className="table-shell">
              {departments.length === 0 ? (
                <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                  No departments yet. Create the first one from the panel on the right.
                </div>
              ) : (
                departments.map((department) => (
                  <div key={department.id} className="table-row">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-slate-900">
                          {department.name}
                        </h3>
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
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        code: {department.code ?? 'Not set'}
                      </p>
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
          </SectionCard>
        }
        aside={
          <>
            <SectionCard
              label="Department editor"
              title={editingId ? 'Update a department' : 'Create a department'}
              description="Keep codes optional, but consistent when used. This is the quiet detail pattern adapted for a compact admin workflow."
            >
              <div className="space-y-4">
                <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                  Department name <span className="text-[color:var(--danger)]">*</span>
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
                  {editingId ? (
                    <button type="button" onClick={resetForm} className="btn-secondary">
                      Cancel edit
                    </button>
                  ) : null}
                </div>
                {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
                {error ? <p className="feedback-error">{error}</p> : null}
              </div>
            </SectionCard>
            <InfoCard label="Rules in v1">
              <ul className="space-y-3 pl-4">
                <li>Department names must be unique within a tenant.</li>
                <li>Department codes stay optional but unique when present.</li>
                <li>Archiving blocks new assignment but keeps history readable.</li>
              </ul>
            </InfoCard>
          </>
        }
      />
    </div>
  );
}
