'use client';

import Image from 'next/image';
import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';

type HelpdeskMode = 'tenant_admin' | 'employee' | 'manager';

type HelpdeskCategory = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
};

type HelpdeskTicketSummary = {
  id: string;
  ticketNumber: string;
  subject: string;
  message: string;
  status: 'new' | 'open' | 'in_progress' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'critical';
  category: {
    id: string;
    name: string;
    code: string;
  };
  createdBy: {
    membershipId: string;
    role: string;
    displayName: string;
    email: string;
    employeeId: string | null;
  };
  repliesCount: number;
  attachmentsCount: number;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
};

type HelpdeskTicketDetail = HelpdeskTicketSummary & {
  lineManager: {
    membershipId: string;
    displayName: string;
    email: string;
  } | null;
  attachments: Array<{
    id: string;
    fileName: string;
    fileUrl: string;
    mimeType: string | null;
    fileSizeBytes: number;
    createdAt: string;
  }>;
  replies: Array<{
    id: string;
    message: string;
    author: {
      membershipId: string;
      role: string;
      displayName: string;
      email: string;
      employeeId: string | null;
    };
    attachments: Array<{
      id: string;
      fileName: string;
      fileUrl: string;
      mimeType: string | null;
      fileSizeBytes: number;
      createdAt: string;
    }>;
    createdAt: string;
    updatedAt: string;
  }>;
  activities: Array<{
    id: string;
    eventType: string;
    eventLabel: string;
    actor: {
      membershipId: string;
      role: string;
      displayName: string;
      email: string;
      employeeId: string | null;
    };
    eventPayload: Record<string, unknown> | null;
    createdAt: string;
  }>;
};

type HelpdeskWorkspaceProps = {
  mode: HelpdeskMode;
  title: string;
  description: string;
};

type ReplyFilePreview = {
  name: string;
  sizeBytes: number;
  mimeType: string;
  previewUrl: string | null;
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
    throw new Error(data?.error?.message ?? `Request failed (${response.status})`);
  }

  return data as T;
};

const statusBadgeClass = (status: HelpdeskTicketSummary['status']) => {
  switch (status) {
    case 'new':
      return 'status-pill-brand';
    case 'open':
      return 'status-pill-warning';
    case 'in_progress':
      return 'status-pill-neutral';
    case 'resolved':
      return 'status-pill-success';
    case 'closed':
      return 'status-pill-neutral';
  }
};

const priorityBadgeClass = (priority: HelpdeskTicketSummary['priority']) => {
  switch (priority) {
    case 'critical':
      return 'status-pill-danger';
    case 'high':
      return 'status-pill-warning';
    case 'medium':
      return 'status-pill-brand';
    case 'low':
      return 'status-pill-success';
  }
};

const formatFileSize = (bytes: number) => {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatLabel = (value: string) =>
  value
    .split('_')
    .map((part) => part.slice(0, 1).toUpperCase() + part.slice(1))
    .join(' ');

export function HelpdeskWorkspace({ mode, title, description }: HelpdeskWorkspaceProps) {
  type HelpdeskAction = 'refresh' | 'create' | 'reply' | 'status' | 'priority' | 'close';
  const canCreate = mode === 'employee';
  const canManage = mode === 'tenant_admin';
  const defaultView = mode === 'tenant_admin' ? 'all' : mode === 'manager' ? 'team' : 'own';

  const [categories, setCategories] = useState<HelpdeskCategory[]>([]);
  const [tickets, setTickets] = useState<HelpdeskTicketSummary[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<HelpdeskTicketDetail | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [detailPending, startDetailTransition] = useTransition();
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [activeAction, setActiveAction] = useState<HelpdeskAction | null>(null);
  const [loadingTicketId, setLoadingTicketId] = useState<string | null>(null);

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    priority: '',
    categoryId: ''
  });
  const [appliedFilters, setAppliedFilters] = useState(filters);

  const [createForm, setCreateForm] = useState({
    categoryId: '',
    priority: 'medium' as HelpdeskTicketSummary['priority'],
    subject: '',
    message: '',
    notifyLineManager: false
  });
  const [createFiles, setCreateFiles] = useState<FileList | null>(null);
  const [replyMessage, setReplyMessage] = useState('');
  const [replyFiles, setReplyFiles] = useState<FileList | null>(null);
  const [replyFilePreviews, setReplyFilePreviews] = useState<ReplyFilePreview[]>([]);
  const [statusDraft, setStatusDraft] = useState<HelpdeskTicketSummary['status']>('open');
  const [priorityDraft, setPriorityDraft] = useState<HelpdeskTicketSummary['priority']>('medium');

  const loadCategories = () => {
    startTransition(async () => {
      try {
        const response = await requestJson<{ categories: HelpdeskCategory[] }>(
          '/api/tenant/helpdesk/categories'
        );
        setCategories(response.categories);
        setCreateForm((current) => ({
          ...current,
          categoryId: current.categoryId || response.categories[0]?.id || ''
        }));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load categories');
      }
    });
  };

  const buildTicketsUrl = useCallback(() => {
    const searchParams = new URLSearchParams();
    searchParams.set('view', defaultView);
    if (appliedFilters.search.trim()) {
      searchParams.set('search', appliedFilters.search.trim());
    }
    if (appliedFilters.status) {
      searchParams.set('status', appliedFilters.status);
    }
    if (appliedFilters.priority) {
      searchParams.set('priority', appliedFilters.priority);
    }
    if (appliedFilters.categoryId) {
      searchParams.set('categoryId', appliedFilters.categoryId);
    }
    return `/api/tenant/helpdesk/tickets?${searchParams.toString()}`;
  }, [appliedFilters.categoryId, appliedFilters.priority, appliedFilters.search, appliedFilters.status, defaultView]);

  const loadTickets = useCallback((action?: HelpdeskAction) => {
    if (action) {
      setActiveAction(action);
    }

    startTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ tickets: HelpdeskTicketSummary[] }>(
          buildTicketsUrl()
        );
        setTickets(response.tickets);

        const nextTicketId = selectedTicketId ?? response.tickets[0]?.id ?? null;
        setSelectedTicketId(nextTicketId);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load tickets');
      } finally {
        if (action) {
          setActiveAction(null);
        }
      }
    });
  }, [buildTicketsUrl, selectedTicketId, startTransition]);

  const loadTicketDetail = (ticketId: string) => {
    startDetailTransition(async () => {
      setError(null);
      try {
        const response = await requestJson<{ ticket: HelpdeskTicketDetail }>(
          `/api/tenant/helpdesk/tickets/${ticketId}`
        );
        setSelectedTicket(response.ticket);
        setStatusDraft(response.ticket.status);
        setPriorityDraft(response.ticket.priority);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load ticket details');
      }
    });
  };

  useEffect(() => {
    loadCategories();
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (!selectedTicketId) {
      setSelectedTicket(null);
      return;
    }

    loadTicketDetail(selectedTicketId);
  }, [selectedTicketId]);

  useEffect(() => {
    if (!detailPending) {
      setLoadingTicketId(null);
    }
  }, [detailPending]);

  useEffect(() => {
    const previewUrlsToRevoke: string[] = [];

    if (!replyFiles || replyFiles.length === 0) {
      setReplyFilePreviews([]);
      return () => {
        previewUrlsToRevoke.forEach((url) => URL.revokeObjectURL(url));
      };
    }

    const previews = Array.from(replyFiles).map((file) => {
      const canPreviewImage = file.type.startsWith('image/');
      const previewUrl = canPreviewImage ? URL.createObjectURL(file) : null;
      if (previewUrl) {
        previewUrlsToRevoke.push(previewUrl);
      }

      return {
        name: file.name,
        sizeBytes: file.size,
        mimeType: file.type || 'application/octet-stream',
        previewUrl
      };
    });

    setReplyFilePreviews(previews);

    return () => {
      previewUrlsToRevoke.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [replyFiles]);

  const createTicket = () => {
    if (!canCreate) {
      setError('Only employees can create tickets from this page.');
      return;
    }

    if (!createForm.categoryId) {
      setError('Category is required.');
      return;
    }

    if (createForm.subject.trim().length < 3) {
      setError('Subject must be at least 3 characters.');
      return;
    }

    if (createForm.message.trim().length < 3) {
      setError('Message must be at least 3 characters.');
      return;
    }

    setActiveAction('create');
    startTransition(async () => {
      setStatusMessage(null);
      setError(null);

      try {
        const formData = new FormData();
        formData.set('categoryId', createForm.categoryId);
        formData.set('priority', createForm.priority);
        formData.set('subject', createForm.subject);
        formData.set('message', createForm.message);
        formData.set('notifyLineManager', String(createForm.notifyLineManager));

        if (createFiles) {
          for (const file of Array.from(createFiles)) {
            formData.append('attachments[]', file);
          }
        }

        const response = await fetch('/api/tenant/helpdesk/tickets', {
          method: 'POST',
          body: formData,
          credentials: 'include'
        });
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error?.message ?? 'Unable to create ticket');
        }

        const createdTicket = data.ticket as HelpdeskTicketDetail;
        setStatusMessage(`Ticket ${createdTicket.ticketNumber} created.`);
        setCreateForm({
          categoryId: createForm.categoryId,
          priority: 'medium',
          subject: '',
          message: '',
          notifyLineManager: false
        });
        setCreateFiles(null);
        setSelectedTicketId(createdTicket.id);
        loadTickets();
      } catch (createError) {
        setError(createError instanceof Error ? createError.message : 'Unable to create ticket');
      } finally {
        setActiveAction(null);
      }
    });
  };

  const addReply = () => {
    if (!selectedTicketId) {
      setError('Select a ticket before adding a reply.');
      return;
    }

    if (!replyMessage.trim()) {
      setError('Reply message is required.');
      return;
    }

    setActiveAction('reply');
    startTransition(async () => {
      setStatusMessage(null);
      setError(null);
      try {
        const formData = new FormData();
        formData.set('message', replyMessage);
        if (replyFiles) {
          for (const file of Array.from(replyFiles)) {
            formData.append('attachments[]', file);
          }
        }

        const response = await fetch(
          `/api/tenant/helpdesk/tickets/${selectedTicketId}/replies`,
          {
            method: 'POST',
            body: formData,
            credentials: 'include'
          }
        );
        const data = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(data?.error?.message ?? 'Unable to add reply');
        }

        setReplyMessage('');
        setReplyFiles(null);
        setStatusMessage('Reply added.');
        loadTicketDetail(selectedTicketId);
        loadTickets();
      } catch (replyError) {
        setError(replyError instanceof Error ? replyError.message : 'Unable to add reply');
      } finally {
        setActiveAction(null);
      }
    });
  };

  const updateStatus = () => {
    if (!canManage) {
      setError('Only tenant admin can update ticket status.');
      return;
    }

    if (!selectedTicketId || !selectedTicket) {
      setError('Select a ticket before updating status.');
      return;
    }

    if (statusDraft === selectedTicket.status) {
      setError('Choose a different status before updating.');
      return;
    }

    setActiveAction('status');
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/helpdesk/tickets/${selectedTicketId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: statusDraft
          })
        });
        setStatusMessage('Ticket status updated.');
        loadTicketDetail(selectedTicketId);
        loadTickets();
      } catch (statusError) {
        setError(statusError instanceof Error ? statusError.message : 'Unable to update status');
      } finally {
        setActiveAction(null);
      }
    });
  };

  const updatePriority = () => {
    if (!canManage) {
      setError('Only tenant admin can update ticket priority.');
      return;
    }

    if (!selectedTicketId || !selectedTicket) {
      setError('Select a ticket before updating priority.');
      return;
    }

    if (priorityDraft === selectedTicket.priority) {
      setError('Choose a different priority before updating.');
      return;
    }

    setActiveAction('priority');
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/helpdesk/tickets/${selectedTicketId}/priority`, {
          method: 'PATCH',
          body: JSON.stringify({
            priority: priorityDraft
          })
        });
        setStatusMessage('Ticket priority updated.');
        loadTicketDetail(selectedTicketId);
        loadTickets();
      } catch (priorityError) {
        setError(priorityError instanceof Error ? priorityError.message : 'Unable to update priority');
      } finally {
        setActiveAction(null);
      }
    });
  };

  const closeTicket = () => {
    if (!selectedTicketId) {
      setError('Select a ticket before closing.');
      return;
    }

    if (selectedTicket?.status === 'closed') {
      setError('Ticket is already closed.');
      return;
    }

    setActiveAction('close');
    startTransition(async () => {
      try {
        await requestJson(`/api/tenant/helpdesk/tickets/${selectedTicketId}/close`, {
          method: 'POST'
        });
        setStatusMessage('Ticket closed.');
        loadTicketDetail(selectedTicketId);
        loadTickets();
      } catch (closeError) {
        setError(closeError instanceof Error ? closeError.message : 'Unable to close ticket');
      } finally {
        setActiveAction(null);
      }
    });
  };

  const openTicketDetail = (ticketId: string) => {
    if (selectedTicketId !== ticketId) {
      setLoadingTicketId(ticketId);
    }
    setSelectedTicketId(ticketId);
    setIsDetailDrawerOpen(true);
  };

  const ticketStats = useMemo(() => {
    return {
      total: tickets.length,
      open: tickets.filter((ticket) =>
        ticket.status === 'new' ||
        ticket.status === 'open' ||
        ticket.status === 'in_progress'
      ).length,
      closed: tickets.filter((ticket) => ticket.status === 'closed').length
    };
  }, [tickets]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Total"
          value={ticketStats.total}
          hint="Tickets visible for your role and filters."
          tone="brand"
        />
        <StatCard
          label="Open"
          value={ticketStats.open}
          hint="New, open, and in-progress tickets needing attention."
          tone="warning"
        />
        <StatCard
          label="Closed"
          value={ticketStats.closed}
          hint="Tickets closed after successful resolution."
          tone="success"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      {canCreate ? (
        <SectionCard
          title="Create ticket"
          description="Raise a helpdesk ticket with category, priority, message, and optional attachments."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Category
              <select
                value={createForm.categoryId}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    categoryId: event.target.value
                  }))
                }
                className="control-input"
              >
                <option value="">Select category</option>
                {categories
                  .filter((category) => category.isActive)
                  .map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
              Priority
              <select
                value={createForm.priority}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    priority: event.target.value as HelpdeskTicketSummary['priority']
                  }))
                }
                className="control-input"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] lg:col-span-2">
              Subject
              <input
                value={createForm.subject}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    subject: event.target.value
                  }))
                }
                className="control-input"
                placeholder="Unable to see April payroll entry"
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] lg:col-span-2">
              Message
              <textarea
                value={createForm.message}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    message: event.target.value
                  }))
                }
                className="control-textarea"
                placeholder="Share details about the issue..."
              />
            </label>
            <label className="grid gap-2 text-sm text-[color:var(--text-muted)] lg:col-span-2">
              Attachments
              <input
                type="file"
                multiple
                onChange={(event) => setCreateFiles(event.target.files)}
                className="control-input"
              />
            </label>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-3 text-sm text-slate-900">
              <input
                type="checkbox"
                checked={createForm.notifyLineManager}
                onChange={(event) =>
                  setCreateForm((current) => ({
                    ...current,
                    notifyLineManager: event.target.checked
                  }))
                }
                className="h-4 w-4 rounded border-[color:var(--border-strong)]"
              />
              Notify line manager
            </label>
            <button
              type="button"
              onClick={createTicket}
              className="btn-primary"
              disabled={activeAction === 'create'}
            >
              {activeAction === 'create' ? 'Creating...' : 'Create ticket'}
            </button>
          </div>
        </SectionCard>
      ) : null}

      <SectionCard
        title={title}
        description={description}
        actions={
          <button
            type="button"
            onClick={() => loadTickets('refresh')}
            className="btn-secondary"
            disabled={activeAction === 'refresh'}
          >
            {activeAction === 'refresh' ? 'Refreshing...' : 'Refresh'}
          </button>
        }
      >
        <div className="space-y-5">
          <div className="filter-bar">
            <input
              value={filters.search}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  search: event.target.value
                }))
              }
              className="control-input"
              placeholder="Search ticket number, subject, employee"
            />
            <select
              value={filters.status}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  status: event.target.value
                }))
              }
              className="control-input"
            >
              <option value="">All statuses</option>
              <option value="new">New</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
            <select
              value={filters.priority}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  priority: event.target.value
                }))
              }
              className="control-input"
            >
              <option value="">All priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
            <select
              value={filters.categoryId}
              onChange={(event) =>
                setFilters((current) => ({
                  ...current,
                  categoryId: event.target.value
                }))
              }
              className="control-input"
            >
              <option value="">All categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setAppliedFilters(filters)}
              className="btn-primary"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={() => {
                const next = {
                  search: '',
                  status: '',
                  priority: '',
                  categoryId: ''
                };
                setFilters(next);
                setAppliedFilters(next);
              }}
              className="btn-secondary"
            >
              Reset
            </button>
          </div>

          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[0.9fr_1.3fr_0.8fr_0.8fr_0.8fr_0.7fr_0.7fr]">
              <span>Ticket</span>
              <span>Subject</span>
              <span>Category</span>
              <span>Raised by</span>
              <span>Status</span>
              <span>Priority</span>
              <span>Action</span>
            </div>
            {tickets.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No tickets found.
              </div>
            ) : (
              tickets.map((ticket) => (
                <div
                  key={ticket.id}
                  className={[
                    'table-grid-row lg:grid-cols-[0.9fr_1.3fr_0.8fr_0.8fr_0.8fr_0.7fr_0.7fr]',
                    selectedTicketId === ticket.id
                      ? 'bg-[color:var(--brand-soft)]'
                      : 'bg-white'
                  ].join(' ')}
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{ticket.ticketNumber}</p>
                    <p className="mt-1 text-xs text-[color:var(--text-soft)]">
                      {new Date(ticket.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">{ticket.subject}</p>
                    <p className="mt-1 text-sm text-[color:var(--text-muted)] line-clamp-2">{ticket.message}</p>
                  </div>
                  <p className="text-sm text-slate-700">{ticket.category.name}</p>
                  <p className="text-sm text-slate-700">{ticket.createdBy.displayName}</p>
                  <div>
                    <span className={statusBadgeClass(ticket.status)}>{formatLabel(ticket.status)}</span>
                  </div>
                  <div>
                    <span className={priorityBadgeClass(ticket.priority)}>{formatLabel(ticket.priority)}</span>
                  </div>
                  <div>
                    <button
                      type="button"
                      onClick={() => openTicketDetail(ticket.id)}
                      className="btn-secondary !rounded-full !px-4 !py-2"
                      disabled={detailPending && loadingTicketId === ticket.id}
                    >
                      {detailPending && loadingTicketId === ticket.id ? 'Loading...' : 'View'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </SectionCard>

      {isDetailDrawerOpen ? (
        <>
          <button
            type="button"
            className="app-drawer-backdrop"
            aria-label="Close ticket detail drawer"
            onClick={() => setIsDetailDrawerOpen(false)}
          />
          <aside className="app-drawer-panel">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-2">
                <p className="section-label">Helpdesk</p>
                <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Ticket details</h2>
                <p className="text-sm text-[color:var(--text-muted)]">
                  View conversation thread, activity history, and manage actions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDetailDrawerOpen(false)}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-6">
              {!selectedTicketId ? (
                <p className="text-sm text-[color:var(--text-muted)]">Select a ticket to view details.</p>
              ) : detailPending ? (
                <p className="text-sm text-[color:var(--text-muted)]">Loading ticket details...</p>
              ) : !selectedTicket ? (
                <p className="text-sm text-[color:var(--text-muted)]">Ticket not found.</p>
              ) : (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-lg font-semibold text-slate-900">
                        {selectedTicket.ticketNumber} - {selectedTicket.subject}
                      </p>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={statusBadgeClass(selectedTicket.status)}>
                          {formatLabel(selectedTicket.status)}
                        </span>
                        <span className={priorityBadgeClass(selectedTicket.priority)}>
                          {formatLabel(selectedTicket.priority)}
                        </span>
                      </div>
                    </div>
                    <p className="mt-3 text-sm text-[color:var(--text-muted)]">{selectedTicket.message}</p>
                    <p className="mt-3 text-xs uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                      Category: {selectedTicket.category.name} | Raised by {selectedTicket.createdBy.displayName}
                    </p>
                  </div>

                  {canManage ? (
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Status
                        <select
                          value={statusDraft}
                          onChange={(event) =>
                            setStatusDraft(event.target.value as HelpdeskTicketSummary['status'])
                          }
                          className="control-input"
                        >
                          <option value="new">New</option>
                          <option value="open">Open</option>
                          <option value="in_progress">In Progress</option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </select>
                        <button
                          type="button"
                          onClick={updateStatus}
                          className="btn-secondary"
                          disabled={activeAction === 'status' || statusDraft === selectedTicket.status}
                        >
                          {activeAction === 'status' ? 'Updating...' : 'Update status'}
                        </button>
                      </label>
                      <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                        Priority
                        <select
                          value={priorityDraft}
                          onChange={(event) =>
                            setPriorityDraft(event.target.value as HelpdeskTicketSummary['priority'])
                          }
                          className="control-input"
                        >
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="critical">Critical</option>
                        </select>
                        <button
                          type="button"
                          onClick={updatePriority}
                          className="btn-secondary"
                          disabled={activeAction === 'priority' || priorityDraft === selectedTicket.priority}
                        >
                          {activeAction === 'priority' ? 'Updating...' : 'Update priority'}
                        </button>
                      </label>
                    </div>
                  ) : null}

                  {selectedTicket.status !== 'closed' &&
                  (canManage || selectedTicket.status === 'resolved') ? (
                    <button
                      type="button"
                      onClick={closeTicket}
                      className="btn-secondary"
                      disabled={activeAction === 'close'}
                    >
                      {activeAction === 'close' ? 'Closing...' : 'Close ticket'}
                    </button>
                  ) : null}

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                      Attachments
                    </h3>
                    {selectedTicket.attachments.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No ticket attachments.</p>
                    ) : (
                      selectedTicket.attachments.map((attachment) => (
                        <a
                          key={attachment.id}
                          href={attachment.fileUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="block rounded-xl border border-[color:var(--border)] bg-white px-4 py-3 text-sm text-slate-900 no-underline"
                        >
                          {attachment.fileName} ({formatFileSize(attachment.fileSizeBytes)})
                        </a>
                      ))
                    )}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                      Conversation
                    </h3>
                    {selectedTicket.replies.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No replies yet.</p>
                    ) : (
                      selectedTicket.replies.map((reply) => (
                        <div
                          key={reply.id}
                          className="rounded-2xl border border-[color:var(--border)] bg-white px-4 py-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">{reply.author.displayName}</p>
                            <p className="text-xs text-[color:var(--text-soft)]">
                              {new Date(reply.createdAt).toLocaleString()}
                            </p>
                          </div>
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">{reply.message}</p>
                          {reply.attachments.length ? (
                            <div className="mt-3 flex flex-wrap gap-2">
                              {reply.attachments.map((attachment) => (
                                <a
                                  key={attachment.id}
                                  href={attachment.fileUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-full border border-[color:var(--border)] px-3 py-1 text-xs text-[color:var(--brand)] no-underline"
                                >
                                  {attachment.fileName}
                                </a>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                      Add reply
                    </h3>
                    <textarea
                      value={replyMessage}
                      onChange={(event) => setReplyMessage(event.target.value)}
                      className="control-textarea"
                      placeholder="Write your reply..."
                    />
                    <input
                      type="file"
                      multiple
                      onChange={(event) => setReplyFiles(event.target.files)}
                      className="control-input"
                    />
                    {replyFilePreviews.length ? (
                      <div className="space-y-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-3">
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                          Selected attachments
                        </p>
                        <div className="space-y-2">
                          {replyFilePreviews.map((filePreview) => (
                            <div
                              key={`${filePreview.name}-${filePreview.sizeBytes}`}
                              className="rounded-xl border border-[color:var(--border)] bg-white p-3"
                            >
                              <p className="text-sm font-semibold text-slate-900">{filePreview.name}</p>
                              <p className="mt-1 text-xs text-[color:var(--text-muted)]">
                                {formatFileSize(filePreview.sizeBytes)} | {filePreview.mimeType}
                              </p>
                              {filePreview.previewUrl ? (
                                <Image
                                  src={filePreview.previewUrl}
                                  alt={filePreview.name}
                                  width={224}
                                  height={112}
                                  unoptimized
                                  className="mt-3 h-28 w-auto rounded-lg border border-[color:var(--border)] object-cover"
                                />
                              ) : null}
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    <button
                      type="button"
                      onClick={addReply}
                      className="btn-primary"
                      disabled={!replyMessage.trim() || activeAction === 'reply'}
                    >
                      {activeAction === 'reply' ? 'Posting...' : 'Add reply'}
                    </button>
                  </div>

                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                      Activity timeline
                    </h3>
                    {selectedTicket.activities.length === 0 ? (
                      <p className="text-sm text-[color:var(--text-muted)]">No activity yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {selectedTicket.activities.map((activity) => (
                          <div
                            key={activity.id}
                            className="rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-sm font-semibold text-slate-900">{activity.eventLabel}</p>
                              <p className="text-xs text-[color:var(--text-soft)]">
                                {new Date(activity.createdAt).toLocaleString()}
                              </p>
                            </div>
                            <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                              by {activity.actor.displayName}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
