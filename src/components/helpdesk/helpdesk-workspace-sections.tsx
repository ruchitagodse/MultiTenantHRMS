'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import {
  HELPDESK_ALLOWED_ATTACHMENT_TYPES_LABEL,
  HELPDESK_ATTACHMENT_ACCEPT,
  HELPDESK_MAX_ATTACHMENT_SIZE_LABEL,
  HELPDESK_MAX_ATTACHMENTS
} from '@/shared/helpdesk/helpdesk-attachment-policy';

export type HelpdeskMode = 'tenant_admin' | 'employee' | 'manager';

export type HelpdeskCategory = {
  id: string;
  tenantId: string;
  name: string;
  code: string;
  description: string | null;
  isActive: boolean;
};

export type HelpdeskTicketSummary = {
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

export type HelpdeskTicketDetail = HelpdeskTicketSummary & {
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

export type ReplyFilePreview = {
  name: string;
  sizeBytes: number;
  mimeType: string;
  previewUrl: string | null;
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
    return `${String(bytes)} B`;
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

export function HelpdeskStats({
  total,
  open,
  closed
}: {
  total: number;
  open: number;
  closed: number;
}) {
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <StatCard
        label="Total"
        value={total}
        hint="Tickets visible for your role and filters."
        tone="brand"
      />
      <StatCard
        label="Open"
        value={open}
        hint="New, open, and in-progress tickets needing attention."
        tone="warning"
      />
      <StatCard
        label="Closed"
        value={closed}
        hint="Tickets closed after successful resolution."
        tone="success"
      />
    </div>
  );
}

export function HelpdeskCreateTicketDrawer({
  isOpen,
  onClose,
  categories,
  createForm,
  error,
  activeAction,
  isBusy,
  onCreateFormChange,
  onCreateFilesChange,
  createFiles,
  onRemoveCreateFile,
  onCreateTicket
}: {
  isOpen: boolean;
  onClose: () => void;
  categories: HelpdeskCategory[];
  createForm: {
    categoryId: string;
    priority: HelpdeskTicketSummary['priority'];
    subject: string;
    message: string;
    notifyLineManager: boolean;
  };
  error: string | null;
  activeAction: string | null;
  isBusy: boolean;
  onCreateFormChange: (updater: (current: {
    categoryId: string;
    priority: HelpdeskTicketSummary['priority'];
    subject: string;
    message: string;
    notifyLineManager: boolean;
  }) => {
    categoryId: string;
    priority: HelpdeskTicketSummary['priority'];
    subject: string;
    message: string;
    notifyLineManager: boolean;
  }) => void;
  onCreateFilesChange: (files: File[]) => void | Promise<void>;
  createFiles: File[];
  onRemoveCreateFile: (index: number) => void;
  onCreateTicket: () => void;
}) {
  const errorRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (error) {
      errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [error]);

  if (!isOpen) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        className="app-drawer-backdrop"
        aria-label="Close create ticket drawer"
        onClick={onClose}
      />
      <aside className="app-drawer-panel" role="dialog" aria-modal="true" aria-label="Create ticket">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <p className="section-label">Helpdesk</p>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">Create ticket</h2>
            <p className="text-sm text-[color:var(--text-muted)]">
              Raise a helpdesk ticket with category, priority, message, and optional attachments.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary !px-4 !py-2"
            disabled={isBusy}
          >
            Close
          </button>
        </div>

        {error ? (
          <p ref={errorRef} className="feedback-error mt-5" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-6 grid gap-4 lg:grid-cols-2">
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
            Category
            <select
              value={createForm.categoryId}
              onChange={(event) => {
                onCreateFormChange((current) => ({
                  ...current,
                  categoryId: event.target.value
                }));
              }}
              className="control-input"
              disabled={isBusy}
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
              onChange={(event) => {
                onCreateFormChange((current) => ({
                  ...current,
                  priority: event.target.value as HelpdeskTicketSummary['priority']
                }));
              }}
              className="control-input"
              disabled={isBusy}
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
              onChange={(event) => {
                onCreateFormChange((current) => ({
                  ...current,
                  subject: event.target.value
                }));
              }}
              className="control-input"
              placeholder="Unable to see April payroll entry"
              disabled={isBusy}
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)] lg:col-span-2">
            Message
            <textarea
              value={createForm.message}
              onChange={(event) => {
                onCreateFormChange((current) => ({
                  ...current,
                  message: event.target.value
                }));
              }}
              className="control-textarea"
              placeholder="Share details about the issue..."
              disabled={isBusy}
            />
          </label>
          <label className="grid gap-2 text-sm text-[color:var(--text-muted)] lg:col-span-2">
            Attachments
            <input
              type="file"
              multiple
              accept={HELPDESK_ATTACHMENT_ACCEPT}
              onChange={(event) => {
                onCreateFilesChange(Array.from(event.target.files ?? []));
                event.target.value = '';
              }}
              className="control-input"
              disabled={isBusy}
            />
            <p className="text-xs text-[color:var(--text-muted)]">
              Allowed: {HELPDESK_ALLOWED_ATTACHMENT_TYPES_LABEL}. Maximum {HELPDESK_MAX_ATTACHMENTS} files, {HELPDESK_MAX_ATTACHMENT_SIZE_LABEL} per file.
            </p>
            {createFiles.length ? (
              <div className="space-y-2 rounded-xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-3">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                  Selected attachments ({createFiles.length}/{HELPDESK_MAX_ATTACHMENTS})
                </p>
                {createFiles.map((file, index) => (
                  <div key={`${file.name}-${String(index)}`} className="flex items-center justify-between gap-3 rounded-lg bg-white px-3 py-2">
                    <p className="min-w-0 truncate text-sm text-slate-900">
                      {file.name} <span className="text-xs text-[color:var(--text-muted)]">({formatFileSize(file.size)})</span>
                    </p>
                    <button type="button" className="text-xs font-semibold text-rose-700" onClick={() => onRemoveCreateFile(index)} disabled={isBusy}>
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            ) : null}
          </label>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <label className="flex items-center gap-3 text-sm text-slate-900">
            <input
              type="checkbox"
              checked={createForm.notifyLineManager}
              onChange={(event) => {
                onCreateFormChange((current) => ({
                  ...current,
                  notifyLineManager: event.target.checked
                }));
              }}
              className="h-4 w-4 rounded border-[color:var(--border-strong)]"
              disabled={isBusy}
            />
            Notify line manager
          </label>
          <button
            type="button"
            onClick={() => {
              onCreateTicket();
            }}
            className="btn-primary"
            disabled={isBusy}
          >
            {activeAction === 'create' ? 'Creating...' : isBusy ? 'Please wait...' : 'Create ticket'}
          </button>
        </div>
      </aside>
    </>
  );
}

export function HelpdeskTicketsSection({
  title,
  description,
  categories,
  filters,
  tickets,
  selectedTicketId,
  activeAction,
  isBusy,
  ticketsLoading,
  detailPending,
  loadingTicketId,
  onRefresh,
  onFiltersChange,
  onApplyFilters,
  onResetFilters,
  onOpenTicketDetail
}: {
  title: string;
  description: string;
  categories: HelpdeskCategory[];
  filters: {
    search: string;
    status: string;
    priority: string;
    categoryId: string;
  };
  tickets: HelpdeskTicketSummary[];
  selectedTicketId: string | null;
  activeAction: string | null;
  isBusy: boolean;
  ticketsLoading: boolean;
  detailPending: boolean;
  loadingTicketId: string | null;
  onRefresh: () => void;
  onFiltersChange: (updater: (current: {
    search: string;
    status: string;
    priority: string;
    categoryId: string;
  }) => {
    search: string;
    status: string;
    priority: string;
    categoryId: string;
  }) => void;
  onApplyFilters: () => void;
  onResetFilters: () => void;
  onOpenTicketDetail: (ticketId: string) => void;
}) {
  return (
    <SectionCard
      title={title}
      description={description}
      actions={
        <button
          type="button"
          onClick={onRefresh}
          className="btn-secondary"
          disabled={isBusy}
        >
          {activeAction === 'refresh' ? 'Refreshing...' : 'Refresh'}
        </button>
      }
    >
      <div className="space-y-5">
        <div className="filter-bar">
          <input
            value={filters.search}
            onChange={(event) => {
              onFiltersChange((current) => ({
                ...current,
                search: event.target.value
              }));
            }}
            className="control-input"
            placeholder="Search ticket number, subject, employee"
            disabled={isBusy}
          />
          <select
            value={filters.status}
            onChange={(event) => {
              onFiltersChange((current) => ({
                ...current,
                status: event.target.value
              }));
            }}
            className="control-input"
            disabled={isBusy}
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
            onChange={(event) => {
              onFiltersChange((current) => ({
                ...current,
                priority: event.target.value
              }));
            }}
            className="control-input"
            disabled={isBusy}
          >
            <option value="">All priorities</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
          <select
            value={filters.categoryId}
            onChange={(event) => {
              onFiltersChange((current) => ({
                ...current,
                categoryId: event.target.value
              }));
            }}
            className="control-input"
            disabled={isBusy}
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
            onClick={() => {
              onApplyFilters();
            }}
            className="btn-primary"
            disabled={isBusy}
          >
            {ticketsLoading ? 'Applying...' : 'Apply filters'}
          </button>
          <button
            type="button"
            onClick={() => {
              onResetFilters();
            }}
            className="btn-secondary"
            disabled={isBusy}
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
          {ticketsLoading ? (
            Array.from({ length: 6 }).map((_, index) => (
              <div
                key={`helpdesk-ticket-skeleton-${String(index)}`}
                className="table-grid-row lg:grid-cols-[0.9fr_1.3fr_0.8fr_0.8fr_0.8fr_0.7fr_0.7fr]"
              >
                <div className="space-y-2">
                  <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-28 animate-pulse rounded bg-slate-100" />
                </div>
                <div className="space-y-2">
                  <div className="h-4 w-3/4 animate-pulse rounded bg-slate-200" />
                  <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                </div>
                <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                <div className="h-6 w-16 animate-pulse rounded-full bg-slate-100" />
                <div className="h-6 w-16 animate-pulse rounded-full bg-slate-100" />
                <div className="h-9 w-20 animate-pulse rounded-full bg-slate-100" />
              </div>
            ))
          ) : tickets.length === 0 ? (
            <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
              No tickets found.
            </div>
          ) : (
            tickets.map((ticket) => (
              <div
                key={ticket.id}
                className={[
                  'table-grid-row lg:grid-cols-[0.9fr_1.3fr_0.8fr_0.8fr_0.8fr_0.7fr_0.7fr]',
                  selectedTicketId === ticket.id ? 'bg-[color:var(--brand-soft)]' : 'bg-white'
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
                  <p className="mt-1 line-clamp-2 text-sm text-[color:var(--text-muted)]">
                    {ticket.message}
                  </p>
                </div>
                <p className="text-sm text-slate-700">{ticket.category.name}</p>
                <p className="text-sm text-slate-700">{ticket.createdBy.displayName}</p>
                <div>
                  <span className={statusBadgeClass(ticket.status)}>
                    {formatLabel(ticket.status)}
                  </span>
                </div>
                <div>
                  <span className={priorityBadgeClass(ticket.priority)}>
                    {formatLabel(ticket.priority)}
                  </span>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenTicketDetail(ticket.id);
                    }}
                    className="btn-secondary !rounded-full !px-4 !py-2"
                    disabled={isBusy}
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
  );
}

export function HelpdeskTicketDetailDrawer({
  canManage,
  isOpen,
  selectedTicketId,
  selectedTicket,
  detailPending,
  statusDraft,
  priorityDraft,
  replyMessage,
  replyFilePreviews,
  activeAction,
  isBusy,
  onClose,
  onStatusDraftChange,
  onPriorityDraftChange,
  onUpdateStatus,
  onUpdatePriority,
  onCloseTicket,
  onReplyMessageChange,
  onReplyFilesChange,
  onRemoveReplyFile,
  onAddReply
}: {
  canManage: boolean;
  isOpen: boolean;
  selectedTicketId: string | null;
  selectedTicket: HelpdeskTicketDetail | null;
  detailPending: boolean;
  statusDraft: HelpdeskTicketSummary['status'];
  priorityDraft: HelpdeskTicketSummary['priority'];
  replyMessage: string;
  replyFilePreviews: ReplyFilePreview[];
  activeAction: string | null;
  isBusy: boolean;
  onClose: () => void;
  onStatusDraftChange: (value: HelpdeskTicketSummary['status']) => void;
  onPriorityDraftChange: (value: HelpdeskTicketSummary['priority']) => void;
  onUpdateStatus: () => void;
  onUpdatePriority: () => void;
  onCloseTicket: () => void;
  onReplyMessageChange: (value: string) => void;
  onReplyFilesChange: (files: File[]) => void | Promise<void>;
  onRemoveReplyFile: (index: number) => void;
  onAddReply: () => void;
}) {
  if (!isOpen) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        className="app-drawer-backdrop"
        aria-label="Close ticket detail drawer"
        onClick={onClose}
      />
      <aside className="app-drawer-panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-2">
            <p className="section-label">Helpdesk</p>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900">
              Ticket details
            </h2>
            <p className="text-sm text-[color:var(--text-muted)]">
              View conversation thread, activity history, and manage actions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
            }}
            className="btn-secondary !px-4 !py-2"
            disabled={isBusy}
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
                <p className="mt-3 text-sm text-[color:var(--text-muted)]">
                  {selectedTicket.message}
                </p>
                <p className="mt-3 text-xs uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                  Category: {selectedTicket.category.name} | Raised by{' '}
                  {selectedTicket.createdBy.displayName}
                </p>
              </div>

              {canManage ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Status
                    <select
                      value={statusDraft}
                      onChange={(event) => {
                        onStatusDraftChange(
                          event.target.value as HelpdeskTicketSummary['status']
                        );
                      }}
                      className="control-input"
                      disabled={isBusy}
                    >
                      <option value="new">New</option>
                      <option value="open">Open</option>
                      <option value="in_progress">In Progress</option>
                      <option value="resolved">Resolved</option>
                      <option value="closed">Closed</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateStatus();
                      }}
                      className="btn-secondary"
                      disabled={
                        isBusy || statusDraft === selectedTicket.status
                      }
                    >
                      {activeAction === 'status' ? 'Updating...' : 'Update status'}
                    </button>
                  </label>
                  <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                    Priority
                    <select
                      value={priorityDraft}
                      onChange={(event) => {
                        onPriorityDraftChange(
                          event.target.value as HelpdeskTicketSummary['priority']
                        );
                      }}
                      className="control-input"
                      disabled={isBusy}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdatePriority();
                      }}
                      className="btn-secondary"
                      disabled={
                        isBusy || priorityDraft === selectedTicket.priority
                      }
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
                  onClick={() => {
                    onCloseTicket();
                  }}
                  className="btn-secondary"
                  disabled={isBusy}
                >
                  {activeAction === 'close' ? 'Closing...' : 'Close ticket'}
                </button>
              ) : null}

              <div className="space-y-3">
                <h3 className="text-sm font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                  Attachments
                </h3>
                {selectedTicket.attachments.length === 0 ? (
                  <p className="text-sm text-[color:var(--text-muted)]">
                    No ticket attachments.
                  </p>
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
                        <p className="text-sm font-semibold text-slate-900">
                          {reply.author.displayName}
                        </p>
                        <p className="text-xs text-[color:var(--text-soft)]">
                          {new Date(reply.createdAt).toLocaleString()}
                        </p>
                      </div>
                      <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                        {reply.message}
                      </p>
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
                  onChange={(event) => {
                    onReplyMessageChange(event.target.value);
                  }}
                  className="control-textarea"
                  placeholder="Write your reply..."
                  disabled={isBusy}
                />
                <input
                  type="file"
                  multiple
                  accept={HELPDESK_ATTACHMENT_ACCEPT}
                  onChange={(event) => {
                    onReplyFilesChange(Array.from(event.target.files ?? []));
                    event.target.value = '';
                  }}
                  className="control-input"
                  disabled={isBusy}
                />
                <p className="text-xs text-[color:var(--text-muted)]">
                  Allowed: {HELPDESK_ALLOWED_ATTACHMENT_TYPES_LABEL}. Maximum {HELPDESK_MAX_ATTACHMENTS} files, {HELPDESK_MAX_ATTACHMENT_SIZE_LABEL} per file.
                </p>
                {replyFilePreviews.length ? (
                  <div className="space-y-3 rounded-2xl border border-[color:var(--border)] bg-[color:var(--surface-muted)] p-3">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--text-soft)]">
                      Selected attachments
                    </p>
                    <div className="space-y-2">
                      {replyFilePreviews.map((filePreview, index) => (
                        <div
                          key={`${filePreview.name}-${String(filePreview.sizeBytes)}`}
                          className="rounded-xl border border-[color:var(--border)] bg-white p-3"
                        >
                          <p className="text-sm font-semibold text-slate-900">
                            {filePreview.name}
                          </p>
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
                          <button type="button" className="mt-2 text-xs font-semibold text-rose-700" onClick={() => onRemoveReplyFile(index)} disabled={isBusy}>
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    onAddReply();
                  }}
                  className="btn-primary"
                  disabled={!replyMessage.trim() || isBusy}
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
                          <p className="text-sm font-semibold text-slate-900">
                            {activity.eventLabel}
                          </p>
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
  );
}
