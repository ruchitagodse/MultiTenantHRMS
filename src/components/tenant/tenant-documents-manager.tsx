'use client';

import { useEffect, useMemo, useState, useTransition } from 'react';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { FormLabel, SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDateTime } from '@/shared/config/date-display';
import {
  DOCUMENT_UPLOAD_ACCEPT,
  DOCUMENT_UPLOAD_ALLOWED_TYPES_LABEL,
  DOCUMENT_UPLOAD_MAX_SIZE_LABEL,
  getDocumentUploadValidationError
} from '@/shared/documents/document-upload-policy';

type TenantDocument = {
  id: string;
  title: string;
  description: string | null;
  fileName: string;
  fileUrl: string;
  mimeType: string | null;
  fileSizeBytes: number;
  visibleToEmployee: boolean;
  versionNumber?: number;
  createdAt: string;
  documentKind?: 'policy' | 'handbook' | 'hr_notice';
};

type TenantDocumentVersion = {
  id: string;
  versionNumber: number;
  title: string;
  description: string | null;
  fileName: string;
  fileUrl: string;
  storagePath: string;
  mimeType: string | null;
  fileSizeBytes: number;
  visibleToEmployee: boolean;
  createdAt: string;
  createdByMembership: {
    id: string;
    user: {
      email: string;
      displayName: string | null;
    };
  };
  documentKind?: 'policy' | 'handbook' | 'hr_notice';
};

type TenantDocumentHistoryResponse = {
  document: TenantDocument;
  versions: TenantDocumentVersion[];
};

type DrawerMode = 'create' | 'edit' | 'version';
type CloseConfirmation = 'form' | 'history' | null;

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

const requestMultipart = async <T,>(input: RequestInfo, method: string, formData: FormData) => {
  const response = await fetch(input, { method, body: formData, credentials: 'include' });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new Error(getErrorMessage(data, 'Request failed'));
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
  const { settings: dateDisplaySettings } = useTenantDateTimeFormat();
  const [documents, setDocuments] = useState<TenantDocument[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [visibleToEmployee, setVisibleToEmployee] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<DrawerMode | null>(null);
  const [drawerDocument, setDrawerDocument] = useState<TenantDocument | null>(null);
  const [closeConfirmation, setCloseConfirmation] = useState<CloseConfirmation>(null);
  const [editingDocumentId, setEditingDocumentId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyDocument, setHistoryDocument] = useState<TenantDocument | null>(null);
  const [historyVersions, setHistoryVersions] = useState<TenantDocumentVersion[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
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
        setError(loadError instanceof Error ? loadError.message : 'Unable to load HR Policies');
      }
    });
  };

  useEffect(() => {
    loadDocuments();
  }, []);

  const resetForm = () => {
    setCloseConfirmation(null);
    setTitle('');
    setDescription('');
    setFile(null);
    setVisibleToEmployee(true);
    setEditingDocumentId(null);
    setDrawerMode(null);
    setDrawerDocument(null);
    setDrawerOpen(false);
  };

  const resetHistoryDrawer = () => {
    setCloseConfirmation(null);
    setHistoryOpen(false);
    setHistoryDocument(null);
    setHistoryVersions([]);
    setHistoryError(null);
    setHistoryLoading(false);
  };

  const requestFormClose = () => {
    setCloseConfirmation('form');
  };

  const requestHistoryClose = () => {
    setCloseConfirmation('history');
  };

  const cancelCloseConfirmation = () => {
    setCloseConfirmation(null);
  };

  const confirmClose = () => {
    if (closeConfirmation === 'form') {
      resetForm();
    } else if (closeConfirmation === 'history') {
      resetHistoryDrawer();
    }
  };

  const openCreateDrawer = () => {
    setError(null);
    setStatusMessage(null);
    setTitle('');
    setDescription('');
    setFile(null);
    setVisibleToEmployee(true);
    setEditingDocumentId(null);
    setDrawerMode('create');
    setDrawerDocument(null);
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
    setDrawerMode('edit');
    setDrawerDocument(document);
    setDrawerOpen(true);
  };

  const openVersionDrawer = (document: TenantDocument) => {
    setError(null);
    setStatusMessage(null);
    setTitle(document.title);
    setDescription(document.description ?? '');
    setFile(null);
    setVisibleToEmployee(document.visibleToEmployee);
    setEditingDocumentId(document.id);
    setDrawerMode('version');
    setDrawerDocument(document);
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
        setStatusMessage('HR Policies uploaded.');
        resetForm();
        loadDocuments();
      } catch (uploadError) {
        setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload HR Policies');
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
              visibleToEmployee,
              documentKind: 'policy'
            })
          }
        );
        setStatusMessage('HR Policies updated.');
        resetForm();
        loadDocuments();
      } catch (updateError) {
        setError(updateError instanceof Error ? updateError.message : 'Unable to update HR Policies');
      }
    });
  };

  const addDocumentVersion = () => {
    if (!editingDocumentId) {
      setError('Select a document to update.');
      return;
    }
    if (!file) {
      setError('Select a new file before adding a version.');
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
        await requestForm<{ document: TenantDocument }>(
          `/api/tenant/hr-documents/${editingDocumentId}/versions`,
          formData
        );
        setStatusMessage('New HR Policies version added.');
        resetForm();
        loadDocuments();
      } catch (versionError) {
        setError(versionError instanceof Error ? versionError.message : 'Unable to add HR Policies version');
      }
    });
  };

  const deleteDocument = (documentId: string) => {
    const confirmed = window.confirm(
      'Remove this HR Policy? This will remove the current policy and its previous versions.'
    );

    if (!confirmed) {
      return;
    }

    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/hr-documents/${documentId}`, {
          method: 'DELETE'
        });
        setStatusMessage('HR Policies removed.');
        loadDocuments();
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to remove HR Policies');
      }
    });
  };

  const loadDocumentHistory = (document: TenantDocument) => {
    setHistoryDocument(document);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError(null);
    setHistoryVersions([]);

    startTransition(async () => {
      try {
        const response = await requestJson<TenantDocumentHistoryResponse>(
          `/api/tenant/hr-documents/${document.id}/versions`
        );

        setHistoryDocument(response.document);
        setHistoryVersions(response.versions);
      } catch (loadError) {
        setHistoryError(
          loadError instanceof Error ? loadError.message : 'Unable to load versions'
        );
      } finally {
        setHistoryLoading(false);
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
          hint="All active HR Policies in this tenant."
          tone="brand"
        />
        <StatCard
          label="Visible on ESS"
          value={employeeVisibleCount}
          hint="HR Policies that employees can view from /ess/hr-policies."
          tone="success"
        />
        <StatCard
          label="Hidden from ESS"
          value={documents.length - employeeVisibleCount}
          hint="Admin-only HR Policies not shown on employee portal."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="HR Policies list"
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
                <th className="px-4 py-3 font-semibold">HR Policies</th>
                <th className="px-4 py-3 font-semibold">Latest version</th>
                <th className="px-4 py-3 font-semibold">Visibility</th>
                <th className="px-4 py-3 font-semibold">Size</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody>
              {documents.length === 0 ? (
                <tr>
                    <td colSpan={6} className="px-4 py-6 text-[color:var(--text-muted)]">
                    No HR Policies uploaded yet.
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
                      <span className="font-medium text-slate-900">
                        v{document.versionNumber ?? 1}
                      </span>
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
                          onClick={() => openEditDrawer(document)}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            loadDocumentHistory(document);
                          }}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                        >
                          Versions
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
            onClick={requestFormClose}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Quick add</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {drawerMode === 'version'
                    ? 'Add new HR Policies version'
                    : drawerMode === 'edit'
                      ? 'Edit HR Policies'
                      : 'Add HR Policies'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  {drawerMode === 'version'
                    ? 'Upload a replacement file to create the next version.'
                    : drawerMode === 'edit'
                      ? 'Update the policy details without creating a new version.'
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

                {drawerMode !== 'edit' ? (
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    <FormLabel required>{drawerMode === 'version' ? 'New file' : 'File'}</FormLabel>
                    <input
                      type="file"
                      accept={DOCUMENT_UPLOAD_ACCEPT}
                      required
                      className="control-input"
                      onChange={(event) => {
                        const selectedFile = event.target.files?.[0] ?? null;
                        const validationError = selectedFile
                          ? getDocumentUploadValidationError(selectedFile)
                          : null;
                        setError(validationError);
                        setFile(validationError ? null : selectedFile);
                      }}
                    />
                  </label>
                ) : null}
              </div>

              {drawerDocument ? (
                <div className="rounded-xl border border-[color:var(--border)] bg-slate-50 px-4 py-3 text-sm">
                  <p className="font-medium text-slate-900">Current file</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-[color:var(--text-muted)]">{drawerDocument.fileName}</span>
                    <a
                      href={drawerDocument.fileUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-slate-900 underline"
                    >
                      Open current file
                    </a>
                  </div>
                </div>
              ) : null}

              {drawerMode !== 'edit' ? (
                <p className="text-xs text-[color:var(--text-muted)]">
                  {drawerMode === 'version' ? 'Upload a file to add the next version. ' : ''}
                  Allowed: {DOCUMENT_UPLOAD_ALLOWED_TYPES_LABEL}. Maximum size: {DOCUMENT_UPLOAD_MAX_SIZE_LABEL}.
                </p>
              ) : null}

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
                Visible on ESS HR Policies
              </label>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={
                    drawerMode === 'version'
                      ? addDocumentVersion
                      : drawerMode === 'edit'
                        ? updateDocument
                        : uploadDocument
                  }
                  className="btn-primary"
                  disabled={pending}
                >
                  {pending
                    ? drawerMode === 'version'
                      ? 'Adding version...'
                      : drawerMode === 'edit'
                        ? 'Updating...'
                        : 'Uploading...'
                    : drawerMode === 'version'
                      ? 'Add new version'
                      : drawerMode === 'edit'
                        ? 'Update HR Policies'
                        : 'Upload HR Policies'}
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

      {historyOpen ? (
        <>
          <button
            type="button"
            aria-label="Close versions drawer"
            className="app-drawer-backdrop"
            onClick={requestHistoryClose}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Edit HR Policies</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  {historyDocument?.title ?? 'Current document'}
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Review the current uploaded document and its versions below. Add a new version
                  when you are ready to upload a replacement.
                </p>
              </div>
              <button type="button" onClick={resetHistoryDrawer} className="btn-secondary !px-4 !py-2">
                Close
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  if (!historyDocument) {
                    return;
                  }

                  const latestDocument = historyDocument;
                  resetHistoryDrawer();
                  openVersionDrawer(latestDocument);
                }}
                className="btn-primary"
                disabled={!historyDocument}
              >
                Add new version
              </button>
              {historyVersions[0] ? (
                <span className="status-pill-neutral">
                  Latest version v{historyVersions[0].versionNumber}
                </span>
              ) : null}
            </div>

            <div className="mt-8">
              {historyLoading ? (
                <p className="text-sm text-[color:var(--text-muted)]">Loading versions...</p>
              ) : historyError ? (
                <p className="feedback-error">{historyError}</p>
              ) : historyVersions.length === 0 ? (
                <p className="text-sm text-[color:var(--text-muted)]">No versions found.</p>
              ) : (
                <div className="table-shell overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="sticky top-0 z-10 bg-slate-50 text-left text-slate-600">
                      <tr>
                        <th className="px-4 py-3 font-semibold">Version</th>
                        <th className="px-4 py-3 font-semibold">Usage</th>
                        <th className="px-4 py-3 font-semibold">Title</th>
                        <th className="px-4 py-3 font-semibold">Changed by</th>
                        <th className="px-4 py-3 font-semibold">Visibility</th>
                        <th className="px-4 py-3 font-semibold">File</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historyVersions.map((version) => (
                        <tr key={version.id} className="border-t border-[color:var(--border)]">
                          <td className="px-4 py-4 font-semibold text-slate-900">
                            v{version.versionNumber}
                          </td>
                          <td className="px-4 py-4">
                            {version.versionNumber === historyVersions[0]?.versionNumber ? (
                              <span className="font-medium text-slate-900">Current version</span>
                            ) : (
                              <span className="text-slate-500">Not in current use</span>
                            )}
                          </td>
                          <td className="px-4 py-4">
                            <p className="font-medium text-slate-900">{version.title}</p>
                            <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                              {formatDisplayDateTime(version.createdAt, '--', dateDisplaySettings)}
                            </p>
                          </td>
                          <td className="px-4 py-4 text-[color:var(--text-muted)]">
                            {version.createdByMembership.user.displayName ??
                              version.createdByMembership.user.email}
                          </td>
                          <td className="px-4 py-4">
                            {version.visibleToEmployee ? (
                              <span className="status-pill-success">ESS visible</span>
                            ) : (
                              <span className="status-pill-neutral">Admin only</span>
                            )}
                          </td>
                          <td className="px-4 py-4">
                            <a
                              href={version.fileUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="btn-secondary !rounded-full !px-4 !py-2 no-underline"
                            >
                              Open file
                            </a>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </aside>
        </>
      ) : null}

      {closeConfirmation ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/30 px-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="close-confirmation-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <h2 id="close-confirmation-title" className="text-xl font-semibold text-slate-900">
              Close this panel?
            </h2>
            <p className="mt-2 text-sm leading-6 text-[color:var(--text-muted)]">
              Any changes or selections in this panel will be discarded.
            </p>
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" onClick={cancelCloseConfirmation} className="btn-secondary">
                Keep editing
              </button>
              <button type="button" onClick={confirmClose} className="btn-accent">
                Discard changes
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
