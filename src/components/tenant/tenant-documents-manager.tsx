'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { TableLoading } from '@/components/ui/table-loading';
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
  latestVersionNumber: number;
  pagination: DocumentPagination;
};

type DrawerMode = 'create' | 'edit' | 'version';
type CloseConfirmation = 'form' | 'history' | null;
type VisibilityFilter = 'all' | 'visible' | 'hidden';

type DocumentFilters = {
  search: string;
  visibility: VisibilityFilter;
};

type DocumentPagination = {
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
};

type DocumentSummary = {
  totalActiveCount: number;
  visibleActiveCount: number;
  hiddenActiveCount: number;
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
  const [historyLatestVersion, setHistoryLatestVersion] = useState(1);
  const [historyPagination, setHistoryPagination] = useState<DocumentPagination>({
    page: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 1
  });
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removeConfirmation, setRemoveConfirmation] = useState<TenantDocument | null>(null);
  const [search, setSearch] = useState('');
  const [visibility, setVisibility] = useState<VisibilityFilter>('all');
  const [pagination, setPagination] = useState<DocumentPagination>({
    page: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 1
  });
  const [summary, setSummary] = useState<DocumentSummary>({
    totalActiveCount: 0,
    visibleActiveCount: 0,
    hiddenActiveCount: 0
  });
  const [pending, startTransition] = useTransition();
  const documentsRequestRef = useRef(0);
  const documentsControllerRef = useRef<AbortController | null>(null);
  const appliedFiltersRef = useRef<DocumentFilters>({
    search: '',
    visibility: 'all'
  });

  const updateUrlState = (filters: DocumentFilters, page: number, pageSize: number) => {
    const params = new URLSearchParams();
    if (filters.search) params.set('search', filters.search);
    if (filters.visibility !== 'all') params.set('visibility', filters.visibility);
    if (page > 1) params.set('page', String(page));
    if (pageSize !== 10) params.set('pageSize', String(pageSize));

    const query = params.toString();
    window.history.replaceState(null, '', query ? `${window.location.pathname}?${query}` : window.location.pathname);
  };

  const loadDocuments = (
    nextPage = pagination.page,
    nextPageSize = pagination.pageSize,
    nextFilters = appliedFiltersRef.current
  ) => {
    documentsControllerRef.current?.abort();
    const controller = new AbortController();
    documentsControllerRef.current = controller;
    const requestId = ++documentsRequestRef.current;
    updateUrlState(nextFilters, nextPage, nextPageSize);

    startTransition(async () => {
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(nextPage),
          pageSize: String(nextPageSize)
        });
        if (nextFilters.search) params.set('search', nextFilters.search);
        if (nextFilters.visibility !== 'all') params.set('visibility', nextFilters.visibility);

        const response = await requestJson<{
          documents: TenantDocument[];
          totalCount: number;
          page: number;
          pageSize: number;
          totalPages: number;
          summary: DocumentSummary;
        }>(`/api/tenant/hr-documents?${params.toString()}`, { signal: controller.signal });
        if (requestId === documentsRequestRef.current && !controller.signal.aborted) {
          setDocuments(response.documents);
          setPagination({
            page: response.page,
            pageSize: response.pageSize,
            totalCount: response.totalCount,
            totalPages: response.totalPages
          });
          setSummary(response.summary);
        }
      } catch (loadError) {
        if (requestId === documentsRequestRef.current && !controller.signal.aborted) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load HR Policies');
        }
      }
    });
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const initialFilters: DocumentFilters = {
      search: params.get('search') ?? '',
      visibility: ['visible', 'hidden'].includes(params.get('visibility') ?? '')
        ? (params.get('visibility') as VisibilityFilter)
        : 'all'
    };
    const initialPage = Number(params.get('page')) > 0 ? Number(params.get('page')) : 1;
    const initialPageSize = [10, 25, 50, 100].includes(Number(params.get('pageSize')))
      ? Number(params.get('pageSize'))
      : 10;

    setSearch(initialFilters.search);
    setVisibility(initialFilters.visibility);
    appliedFiltersRef.current = initialFilters;
    loadDocuments(initialPage, initialPageSize, initialFilters);

    return () => documentsControllerRef.current?.abort();
    // URL state is read once when the page mounts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if ((!drawerOpen && !historyOpen) || closeConfirmation) {
      return;
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }

      if (drawerOpen) {
        requestFormClose();
      } else if (historyOpen) {
        requestHistoryClose();
      }
    };

    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [closeConfirmation, drawerOpen, historyOpen]);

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
    setHistoryLatestVersion(1);
    setHistoryPagination({ page: 1, pageSize: 10, totalCount: 0, totalPages: 1 });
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
    setStatusMessage(null);
    setError(null);
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/hr-documents/${documentId}`, {
          method: 'DELETE'
        });
        setStatusMessage('HR Policies removed.');
        loadDocuments();
        setRemoveConfirmation(null);
      } catch (deleteError) {
        setError(deleteError instanceof Error ? deleteError.message : 'Unable to remove HR Policies');
        setRemoveConfirmation(null);
      }
    });
  };

  const loadDocumentHistory = (document: TenantDocument) => {
    setHistoryDocument(document);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryError(null);
    setHistoryVersions([]);
    setHistoryLatestVersion(document.versionNumber ?? 1);
    setHistoryPagination((current) => ({ ...current, page: 1, totalCount: 0, totalPages: 1 }));

    startTransition(async () => {
      try {
        const response = await requestJson<TenantDocumentHistoryResponse>(
          `/api/tenant/hr-documents/${document.id}/versions?page=1&pageSize=${historyPagination.pageSize}`
        );

        setHistoryDocument(response.document);
        setHistoryVersions(response.versions);
        setHistoryLatestVersion(response.latestVersionNumber);
        setHistoryPagination(response.pagination);
      } catch (loadError) {
        setHistoryError(
          loadError instanceof Error ? loadError.message : 'Unable to load versions'
        );
      } finally {
        setHistoryLoading(false);
      }
    });
  };

  const loadHistoryPage = (page: number, pageSize = historyPagination.pageSize) => {
    if (!historyDocument || historyLoading || pending) {
      return;
    }

    setHistoryLoading(true);
    setHistoryError(null);
    startTransition(async () => {
      try {
        const response = await requestJson<TenantDocumentHistoryResponse>(
          `/api/tenant/hr-documents/${historyDocument.id}/versions?page=${page}&pageSize=${pageSize}`
        );
        setHistoryDocument(response.document);
        setHistoryVersions(response.versions);
        setHistoryLatestVersion(response.latestVersionNumber);
        setHistoryPagination(response.pagination);
      } catch (loadError) {
        setHistoryError(loadError instanceof Error ? loadError.message : 'Unable to load versions');
      } finally {
        setHistoryLoading(false);
      }
    });
  };

  const applyFilters = () => {
    const nextFilters = { search, visibility };
    appliedFiltersRef.current = nextFilters;
    loadDocuments(1, pagination.pageSize, nextFilters);
  };

  const focusResults = () => {
    window.requestAnimationFrame(() => {
      window.document.getElementById('hr-policies-results')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      });
    });
  };

  const resetFilters = () => {
    const nextFilters: DocumentFilters = {
      search: '',
      visibility: 'all'
    };
    setSearch('');
    setVisibility('all');
    appliedFiltersRef.current = nextFilters;
    loadDocuments(1, pagination.pageSize, nextFilters);
    focusResults();
  };

  const selectVisibilityFilter = (nextVisibility: VisibilityFilter) => {
    if (pending) {
      return;
    }

    const nextFilters: DocumentFilters = {
      search: '',
      visibility: nextVisibility
    };
    setSearch('');
    setVisibility(nextVisibility);
    appliedFiltersRef.current = nextFilters;
    loadDocuments(1, pagination.pageSize, nextFilters);
    focusResults();
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total files"
          value={summary.totalActiveCount}
          hint="All active HR Policies in this tenant."
          tone="brand"
          onClick={pending ? undefined : resetFilters}
          selected={!search && visibility === 'all'}
        />
        <StatCard
          label="Visible on ESS"
          value={summary.visibleActiveCount}
          hint="HR Policies that employees can view from /ess/hr-policies."
          tone="success"
          onClick={() => {
            selectVisibilityFilter('visible');
          }}
          selected={!search && visibility === 'visible'}
        />
        <StatCard
          label="Hidden from ESS"
          value={summary.hiddenActiveCount}
          hint="Admin-only HR Policies not shown on employee portal."
          tone="neutral"
          onClick={() => {
            selectVisibilityFilter('hidden');
          }}
          selected={!search && visibility === 'hidden'}
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <div id="hr-policies-results" className="scroll-mt-6">
        <SectionCard
        title="HR Policies list"
        description="Tenant-wide documents that can be opened from admin and ESS workspaces."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => loadDocuments()} className="btn-secondary" disabled={pending}>
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateDrawer}
              className="btn-primary"
              disabled={pending}
            >
              Add New
            </button>
          </div>
        }
      >
        <div className="grid gap-3 border-b border-[color:var(--border)] pb-5 md:grid-cols-[minmax(0,1fr)_12rem_auto_auto]">
          <label className="grid gap-1 text-sm text-[color:var(--text-muted)]">
            <span>Search documents</span>
            <input
              className="control-input"
              placeholder="Search title, file name, or description"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') applyFilters();
              }}
            />
          </label>
          <label className="grid gap-1 text-sm text-[color:var(--text-muted)]">
            <span>Visibility</span>
            <select className="control-input" value={visibility} onChange={(event) => setVisibility(event.target.value as VisibilityFilter)}>
              <option value="all">All visibility</option>
              <option value="visible">ESS visible</option>
              <option value="hidden">Admin only</option>
            </select>
          </label>
          <button type="button" className="btn-primary self-end" onClick={applyFilters} disabled={pending}>
            Apply
          </button>
          <button type="button" className="btn-secondary self-end" onClick={resetFilters} disabled={pending}>
            Reset
          </button>
        </div>
        <div className="relative" aria-busy={pending}>
          <div className="table-shell overflow-x-auto">
            <table className={`min-w-full text-sm transition-opacity ${pending ? 'opacity-40' : 'opacity-100'}`}>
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
                    {search || visibility !== 'all'
                      ? 'No HR Policies match the current filters.'
                      : 'No HR Policies uploaded yet.'}
                  </td>
                </tr>
              ) : (
                documents.map((document, index) => (
                  <tr key={document.id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-4">{(pagination.page - 1) * pagination.pageSize + index + 1}</td>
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
                          disabled={pending}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            loadDocumentHistory(document);
                          }}
                          className="btn-secondary !rounded-full !px-4 !py-2"
                          disabled={pending}
                        >
                          Versions
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRemoveConfirmation(document);
                          }}
                          className="btn-accent !rounded-full !px-4 !py-2"
                          disabled={pending}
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
          <TableLoading pending={pending} />
        </div>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[color:var(--text-muted)]">
          <span>
            Showing {pagination.totalCount === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1}
            {' '}to {Math.min(pagination.page * pagination.pageSize, pagination.totalCount)} of {pagination.totalCount} documents
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              Per page
              <select
                className="control-input !w-auto !py-1.5"
                value={pagination.pageSize}
                disabled={pending}
                onChange={(event) => loadDocuments(1, Number(event.target.value), appliedFiltersRef.current)}
              >
                <option value="10">10</option>
                <option value="25">25</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </label>
            <button
              type="button"
              className="btn-secondary"
              disabled={pending || pagination.page <= 1}
              onClick={() => loadDocuments(pagination.page - 1)}
            >
              Previous
            </button>
            <span>Page {pagination.page} of {pagination.totalPages}</span>
            <button
              type="button"
              className="btn-secondary"
              disabled={pending || pagination.page >= pagination.totalPages}
              onClick={() => loadDocuments(pagination.page + 1)}
            >
              Next
            </button>
          </div>
        </div>
        </SectionCard>
      </div>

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
              <button type="button" onClick={requestFormClose} className="btn-secondary !px-4 !py-2">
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
                <button type="button" onClick={requestFormClose} className="btn-secondary">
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
              <button type="button" onClick={requestHistoryClose} className="btn-secondary !px-4 !py-2">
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
              {historyLatestVersion ? (
                <span className="status-pill-neutral">
                  Latest version v{historyLatestVersion}
                </span>
              ) : null}
            </div>

            <div className="mt-8">
              <div className="relative min-h-24" aria-busy={historyLoading || pending}>
                <div className="table-shell overflow-x-auto">
                {historyError ? (
                  <p className="feedback-error px-4 py-6">{historyError}</p>
                ) : historyVersions.length === 0 && !historyLoading ? (
                  <p className="px-4 py-6 text-sm text-[color:var(--text-muted)]">No versions found.</p>
                ) : (
                  <table className={`min-w-full text-sm transition-opacity ${historyLoading || pending ? 'opacity-40' : 'opacity-100'}`}>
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
                            {version.versionNumber === historyLatestVersion ? (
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
                )}
                </div>
                <TableLoading pending={historyLoading || pending} />
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-[color:var(--text-muted)]">
                <span>
                  Showing {historyPagination.totalCount === 0 ? 0 : (historyPagination.page - 1) * historyPagination.pageSize + 1}
                  {' '}to {Math.min(historyPagination.page * historyPagination.pageSize, historyPagination.totalCount)} of {historyPagination.totalCount} versions
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-2">
                    Per page
                    <select
                      className="control-input !w-auto !py-1.5"
                      value={historyPagination.pageSize}
                      disabled={historyLoading || pending}
                      onChange={(event) => loadHistoryPage(1, Number(event.target.value))}
                    >
                      <option value="10">10</option>
                      <option value="25">25</option>
                      <option value="50">50</option>
                      <option value="100">100</option>
                    </select>
                  </label>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={historyLoading || pending || historyPagination.page <= 1}
                    onClick={() => loadHistoryPage(historyPagination.page - 1)}
                  >
                    Previous
                  </button>
                  <span>Page {historyPagination.page} of {historyPagination.totalPages}</span>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={historyLoading || pending || historyPagination.page >= historyPagination.totalPages}
                    onClick={() => loadHistoryPage(historyPagination.page + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </>
      ) : null}

      <ConfirmModal
        open={Boolean(closeConfirmation)}
        title="Close this panel?"
        message="Any changes or selections in this panel will be discarded."
        confirmLabel="Discard changes"
        confirmButtonClassName="btn-accent"
        onConfirm={confirmClose}
        onCancel={cancelCloseConfirmation}
      />
      <ConfirmModal
        open={Boolean(removeConfirmation)}
        title="Remove this HR Policy?"
        message="This will remove the current policy and its previous versions."
        confirmLabel="Remove policy"
        confirmButtonClassName="btn-accent"
        pending={pending}
        onConfirm={() => {
          if (removeConfirmation) {
            deleteDocument(removeConfirmation.id);
          }
        }}
        onCancel={() => setRemoveConfirmation(null)}
      />
    </div>
  );
}
