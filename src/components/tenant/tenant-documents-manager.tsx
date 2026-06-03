'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type TenantDocument = {
  id: string;
  title: string;
  description: string | null;
  fileName: string;
  fileUrl: string;
  mimeType: string | null;
  fileSizeBytes: number;
  visibleToEmployee: boolean;
  createdAt: string;
  documentKind?: 'policy' | 'handbook' | 'hr_notice';
};

type ErrorResponse = {
  error?: {
    message?: unknown;
  };
};

const getErrorMessage = (data: unknown, fallback: string) => {
  if (typeof data !== 'object' || data === null) {
    return fallback;
  }

  const response = data as ErrorResponse;
  const message = response.error?.message;

  return typeof message === 'string' ? message : fallback;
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
    throw new Error(getErrorMessage(data, 'Request failed'));
  }

  return data as T;
};

const requestForm = async <T,>(input: RequestInfo, formData: FormData): Promise<T> => {
  const response = await fetch(input, {
    method: 'POST',
    body: formData,
    credentials: 'include'
  });
  const data: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(getErrorMessage(data, 'Request failed'));
  }

  return data as T;
};

const formatFileSize = (size: number) => {
  if (size < 1024) {
    return String(size) + ' B';
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
};

export function TenantDocumentsManager() {
  const [documents, setDocuments] = useState<TenantDocument[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [visibleToEmployee, setVisibleToEmployee] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingDocumentId, setEditingDocumentId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const loadDocuments = () => {
    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ documents: TenantDocument[] }>('/api/tenant/hr-documents');
        setDocuments(response.documents);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load HR documents');
      }
    });
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setFile(null);
    setVisibleToEmployee(true);
    setEditingDocumentId(null);
    setDrawerOpen(false);
  };

  const openCreateDrawer = () => {
    setError(null);
    setStatusMessage(null);
    setTitle('');
    setDescription('');
    setFile(null);
    setVisibleToEmployee(true);
    setEditingDocumentId(null);
    setDrawerOpen(true);
  };

  const openEditDrawer = (document: TenantDocument) => {
    setError(null);
    setStatusMessage(null);
    setTitle(document.title);
    setDescription(document.description ?? '');
    setFile(null);
    setVisibleToEmployee(document.visibleToEmployee);
    setEditingDocumentId(document.id);
    setDrawerOpen(true);
  };

  const uploadDocument = () => {
    if (!file) {
      setError('Select a file before uploading.');
      return;
    }

    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        const formData = new FormData();
        formData.set('title', title);
        formData.set('description', description);
        formData.set('visibleToEmployee', String(visibleToEmployee));
        formData.set('documentKind', 'policy');
        formData.set('file', file);

        await requestForm<{ document: TenantDocument }>('/api/tenant/hr-documents', formData);
        setStatusMessage('HR document uploaded.');
        resetForm();
        loadDocuments();
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload HR document');
      }
    });
  };

  const updateDocument = () => {
    if (!editingDocumentId) {
      setError('Select a document to update.');
      return;
    }

    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson<{ document: TenantDocument }>(
          `/api/tenant/hr-documents/${editingDocumentId}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              title,
              description,
              visibleToEmployee
            })
          }
        );
        setStatusMessage('HR document updated.');
        resetForm();
        loadDocuments();
      } catch (updateError) {
        setError(updateError instanceof Error ? updateError.message : 'Unable to update HR document');
      }
    });
  };

  const deleteDocument = (documentId: string) => {
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/hr-documents/${documentId}`, {
          method: 'DELETE'
        });
        setStatusMessage('HR document removed.');
        loadDocuments();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to remove HR document');
      }
    });
  };

  const employeeVisibleCount = useMemo(
    () => documents.filter((document) => document.visibleToEmployee).length,
    [documents]
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total files"
          value={documents.length}
          hint="All active HR documents in this tenant."
          tone="brand"
        />
        <StatCard
          label="Visible on ESS"
          value={employeeVisibleCount}
          hint="HR documents that employees can view from /ess/documents."
          tone="success"
        />
        <StatCard
          label="Hidden from ESS"
          value={documents.length - employeeVisibleCount}
          hint="Admin-only HR documents not shown on employee portal."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="HR document list"
        description="Tenant-wide documents that can be opened from admin and ESS workspaces."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={loadDocuments} className="btn-secondary">
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateDrawer}
              className="btn-primary"
            >
              Add New
            </button>
          </div>
        }
      >
        <div className="table-shell overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-4 py-3 font-semibold">Sr No</th>
                <th className="px-4 py-3 font-semibold">HR Document</th>
                <th className="px-4 py-3 font-semibold">Visibility</th>
                <th className="px-4 py-3 font-semibold">Size</th>
                <th className="px-4 py-3 font-semibold">View</th>
              </tr>
            </thead>
            <tbody>
              {documents.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-[color:var(--text-muted)]">
                    No HR documents uploaded yet.
                  </td>
                </tr>
              ) : (
                documents.map((document, index) => (
                  <tr key={document.id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-4">{index + 1}</td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-900">{document.title}</p>
                      <p className="text-xs text-[color:var(--text-muted)]">{document.fileName}</p>
                    </td>
                    <td className="px-4 py-4">
                      {document.visibleToEmployee ? (
                        <span className="status-pill-success">ESS visible</span>
                      ) : (
                        <span className="status-pill-neutral">Admin only</span>
                      )}
                    </td>
                    <td className="px-4 py-4 text-[color:var(--text-muted)]">
                      {formatFileSize(document.fileSizeBytes)}
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={document.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-secondary !rounded-full !px-4 !py-2 no-underline"
                        >
                          View
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            openEditDrawer(document);
                          }}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            deleteDocument(document.id);
                          }}
                          className="btn-accent !rounded-full !px-4 !py-2"
                        >
                          Remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {drawerOpen ? (
        <>
          <button
            type="button"
            aria-label="Close add document drawer"
            className="app-drawer-backdrop"
            onClick={resetForm}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Quick add</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {editingDocumentId ? 'Edit HR document' : 'Add HR document'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  {editingDocumentId
                    ? 'Update HR document metadata and ESS visibility settings.'
                    : 'Upload a policy, handbook, or HR notice for tenant and ESS visibility.'}
                </p>
              </div>
              <button type="button" onClick={resetForm} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className={`grid gap-4 ${editingDocumentId ? '' : 'md:grid-cols-2'}`}>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel>Document title</FormLabel>
                    <input
                      value={title}
                      onChange={(event) => {
                        setTitle(event.target.value);
                      }}
                      className="control-input"
                      placeholder="Leave policy 2026"
                    />
                </label>

                {editingDocumentId ? null : (
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>File</FormLabel>
                    <input
                      type="file"
                      className="control-input"
                      onChange={(event) => {
                        setFile(event.target.files?.[0] ?? null);
                      }}
                    />
                  </label>
                )}
              </div>

              {file ? (
                <p className="text-sm text-[color:var(--text-muted)]">Selected: {file.name}</p>
              ) : null}

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <FormLabel>Description</FormLabel>
                <textarea
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                  }}
                  className="control-input min-h-24"
                  placeholder="Optional context shown to employees."
                />
              </label>

              <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={visibleToEmployee}
                  onChange={(event) => {
                    setVisibleToEmployee(event.target.checked);
                  }}
                />
                Visible on ESS documents
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={editingDocumentId ? updateDocument : uploadDocument}
                  className="btn-primary"
                  disabled={pending}
                >
                  {pending
                    ? editingDocumentId
                      ? 'Updating...'
                      : 'Uploading...'
                    : editingDocumentId
                      ? 'Update HR document'
                      : 'Upload HR document'}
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
