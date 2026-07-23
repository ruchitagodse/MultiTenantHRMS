'use client';

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import {
  HelpdeskCreateTicketDrawer,
  HelpdeskStats,
  HelpdeskTicketDetailDrawer,
  HelpdeskTicketsSection,
  type HelpdeskCategory,
  type HelpdeskMode,
  type HelpdeskTicketDetail,
  type HelpdeskTicketSummary,
  type ReplyFilePreview
} from '@/components/helpdesk/helpdesk-workspace-sections';
import {
  getHelpdeskAttachmentValidationError
} from '@/shared/helpdesk/helpdesk-attachment-policy';

type HelpdeskWorkspaceProps = {
  mode: HelpdeskMode;
  title: string;
  description: string;
  initialData: {
    categories: HelpdeskCategory[];
    tickets: HelpdeskTicketSummary[];
  };
};

type HelpdeskAction = 'refresh' | 'create' | 'reply' | 'status' | 'priority' | 'close';

type HelpdeskTicketFilters = {
  search: string;
  status: string;
  priority: string;
  categoryId: string;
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
  const errorData = data as { error?: { message?: string } } | null;

  if (!response.ok) {
    throw new Error(errorData?.error?.message ?? `Request failed (${String(response.status)})`);
  }

  return data as T;
};

const getFileFingerprint = async (file: File) => {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
};

export function HelpdeskWorkspace({
  mode,
  title,
  description,
  initialData
}: HelpdeskWorkspaceProps) {
  const canCreate = mode === 'employee';
  const canManage = mode === 'tenant_admin';
  const defaultView = mode === 'tenant_admin' ? 'all' : mode === 'manager' ? 'team' : 'own';

  const [categories] = useState(initialData.categories);
  const [tickets, setTickets] = useState(initialData.tickets);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [selectedTicket, setSelectedTicket] = useState<HelpdeskTicketDetail | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [createDrawerOpen, setCreateDrawerOpen] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [detailPending, startDetailTransition] = useTransition();
  const [isDetailDrawerOpen, setIsDetailDrawerOpen] = useState(false);
  const [activeAction, setActiveAction] = useState<HelpdeskAction | null>(null);
  const [loadingTicketId, setLoadingTicketId] = useState<string | null>(null);
  const [ticketsLoading, setTicketsLoading] = useState(false);

  const [filters, setFilters] = useState<HelpdeskTicketFilters>({
    search: '',
    status: '',
    priority: '',
    categoryId: ''
  });
  const [appliedFilters, setAppliedFilters] = useState(filters);

  const [createForm, setCreateForm] = useState({
    categoryId: initialData.categories[0]?.id ?? '',
    priority: 'medium' as HelpdeskTicketSummary['priority'],
    subject: '',
    message: '',
    notifyLineManager: false
  });
  const [createFiles, setCreateFiles] = useState<File[]>([]);
  const [replyMessage, setReplyMessage] = useState('');
  const [replyFiles, setReplyFiles] = useState<File[]>([]);
  const [replyFilePreviews, setReplyFilePreviews] = useState<ReplyFilePreview[]>([]);
  const [statusDraft, setStatusDraft] = useState<HelpdeskTicketSummary['status']>('open');
  const [priorityDraft, setPriorityDraft] = useState<HelpdeskTicketSummary['priority']>('medium');

  const updateCreateForm = useCallback(
    (
      updater: (current: {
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
      }
    ) => {
      setCreateError(null);
      setCreateForm(updater);
    },
    []
  );

  const updateCreateFiles = useCallback(async (files: File[]) => {
    const selectedFiles = [...createFiles, ...files];
    const validationError = getHelpdeskAttachmentValidationError(selectedFiles);
    setCreateError(validationError);
    if (validationError) {
      return;
    }

    const fingerprints = new Set<string>();
    const uniqueFiles: File[] = [];
    const duplicateNames: string[] = [];

    for (const file of selectedFiles) {
      const fingerprint = await getFileFingerprint(file);
      if (fingerprints.has(fingerprint)) {
        duplicateNames.push(file.name);
        continue;
      }
      fingerprints.add(fingerprint);
      uniqueFiles.push(file);
    }

    setCreateFiles(uniqueFiles);
    setCreateError(
      duplicateNames.length > 0
        ? `Already selected: ${duplicateNames.join(', ')}`
        : null
    );
  }, [createFiles]);

  const updateReplyFiles = useCallback(async (files: File[]) => {
    const selectedFiles = [...replyFiles, ...files];
    const validationError = getHelpdeskAttachmentValidationError(selectedFiles);
    setError(validationError);
    if (validationError) {
      return;
    }

    const fingerprints = new Set<string>();
    const uniqueFiles: File[] = [];
    const duplicateNames: string[] = [];

    for (const file of selectedFiles) {
      const fingerprint = await getFileFingerprint(file);
      if (fingerprints.has(fingerprint)) {
        duplicateNames.push(file.name);
        continue;
      }
      fingerprints.add(fingerprint);
      uniqueFiles.push(file);
    }

    setReplyFiles(uniqueFiles);
    setError(
      duplicateNames.length > 0
        ? `Already selected: ${duplicateNames.join(', ')}`
        : null
    );
  }, [replyFiles]);

  const removeCreateFile = useCallback((index: number) => {
    setCreateFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
    setCreateError(null);
  }, []);

  const removeReplyFile = useCallback((index: number) => {
    setReplyFiles((current) => current.filter((_, fileIndex) => fileIndex !== index));
    setError(null);
  }, []);

  const buildTicketsUrl = useCallback((nextFilters: HelpdeskTicketFilters = appliedFilters) => {
    const searchParams = new URLSearchParams();
    searchParams.set('view', defaultView);
    if (nextFilters.search.trim()) {
      searchParams.set('search', nextFilters.search.trim());
    }
    if (nextFilters.status) {
      searchParams.set('status', nextFilters.status);
    }
    if (nextFilters.priority) {
      searchParams.set('priority', nextFilters.priority);
    }
    if (nextFilters.categoryId) {
      searchParams.set('categoryId', nextFilters.categoryId);
    }
    return `/api/tenant/helpdesk/tickets?${searchParams.toString()}`;
  }, [
    appliedFilters,
    defaultView
  ]);

  const loadTickets = useCallback(
    (action?: HelpdeskAction, nextFilters?: HelpdeskTicketFilters) => {
      setTicketsLoading(true);
      if (action) {
        setActiveAction(action);
      }

      startTransition(() => {
        void (async () => {
          setError(null);
          try {
            const response = await requestJson<{ tickets: HelpdeskTicketSummary[] }>(
              buildTicketsUrl(nextFilters)
            );
            setTickets(response.tickets);

            if (
              selectedTicketId &&
              !response.tickets.some((ticket) => ticket.id === selectedTicketId)
            ) {
              setSelectedTicketId(null);
              setSelectedTicket(null);
              setIsDetailDrawerOpen(false);
            }
          } catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : 'Unable to load tickets');
          } finally {
            setTicketsLoading(false);
            if (action) {
              setActiveAction(null);
            }
          }
        })();
      });
    },
    [buildTicketsUrl, selectedTicketId, startTransition]
  );

  const loadTicketDetail = useCallback(
    (ticketId: string) => {
      startDetailTransition(() => {
        void (async () => {
          setError(null);
          try {
            const response = await requestJson<{ ticket: HelpdeskTicketDetail }>(
              `/api/tenant/helpdesk/tickets/${ticketId}`
            );
            setSelectedTicket(response.ticket);
            setStatusDraft(response.ticket.status);
            setPriorityDraft(response.ticket.priority);
          } catch (loadError) {
            setError(
              loadError instanceof Error ? loadError.message : 'Unable to load ticket details'
            );
          }
        })();
      });
    },
    [startDetailTransition]
  );

  useEffect(() => {
    if (detailPending) {
      return;
    }

    setLoadingTicketId(null);
  }, [detailPending]);

  useEffect(() => {
    const previewUrlsToRevoke: string[] = [];

    if (replyFiles.length === 0) {
      setReplyFilePreviews([]);
      return () => {
        previewUrlsToRevoke.forEach((url) => {
          URL.revokeObjectURL(url);
        });
      };
    }

    const previews = replyFiles.map((file) => {
      const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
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
      previewUrlsToRevoke.forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, [replyFiles]);

  const createTicket = () => {
    if (!canCreate) {
      setCreateError('Only employees can create tickets from this page.');
      return;
    }

    if (!createForm.categoryId) {
      setCreateError('Category is required.');
      return;
    }

    if (createForm.subject.trim().length < 3) {
      setCreateError('Subject must be at least 3 characters.');
      return;
    }

    if (createForm.message.trim().length < 3) {
      setCreateError('Message must be at least 3 characters.');
      return;
    }

    setActiveAction('create');
    startTransition(() => {
      void (async () => {
        setStatusMessage(null);
        setCreateError(null);

        try {
          const formData = new FormData();
          formData.set('categoryId', createForm.categoryId);
          formData.set('priority', createForm.priority);
          formData.set('subject', createForm.subject);
          formData.set('message', createForm.message);
          formData.set('notifyLineManager', String(createForm.notifyLineManager));

          for (const file of createFiles) {
            formData.append('attachments[]', file);
          }

          const response = await fetch('/api/tenant/helpdesk/tickets', {
            method: 'POST',
            body: formData,
            credentials: 'include'
          });
          const data: unknown = await response.json().catch(() => null);
          const responseData = data as { error?: { message?: string }; ticket?: HelpdeskTicketDetail } | null;
          if (!response.ok) {
            throw new Error(responseData?.error?.message ?? 'Unable to create ticket');
          }

          const createdTicket = responseData?.ticket;
          if (!createdTicket) {
            throw new Error('Unable to create ticket');
          }

          setStatusMessage(`Ticket ${createdTicket.ticketNumber} created.`);
          setCreateForm((current) => ({
            ...current,
            priority: 'medium',
            subject: '',
            message: '',
            notifyLineManager: false
          }));
          setCreateFiles([]);
          setCreateDrawerOpen(false);
          setSelectedTicketId(createdTicket.id);
          setSelectedTicket(createdTicket);
          setStatusDraft(createdTicket.status);
          setPriorityDraft(createdTicket.priority);
          setIsDetailDrawerOpen(true);
          loadTickets();
        } catch (createError) {
          setCreateError(
            createError instanceof Error ? createError.message : 'Unable to create ticket'
          );
        } finally {
          setActiveAction(null);
        }
      })();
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
    startTransition(() => {
      void (async () => {
        setStatusMessage(null);
        setError(null);
        try {
          const formData = new FormData();
          formData.set('message', replyMessage);
          for (const file of replyFiles) {
            formData.append('attachments[]', file);
          }

          const response = await fetch(`/api/tenant/helpdesk/tickets/${selectedTicketId}/replies`, {
            method: 'POST',
            body: formData,
            credentials: 'include'
          });
          const data: unknown = await response.json().catch(() => null);
          const responseData = data as { error?: { message?: string }; ticket?: HelpdeskTicketDetail } | null;
          if (!response.ok) {
            throw new Error(responseData?.error?.message ?? 'Unable to add reply');
          }

          const nextTicket = responseData?.ticket;
          if (!nextTicket) {
            throw new Error('Unable to add reply');
          }

          setReplyMessage('');
          setReplyFiles([]);
          setStatusMessage('Reply added.');
          setSelectedTicket(nextTicket);
          setStatusDraft(nextTicket.status);
          setPriorityDraft(nextTicket.priority);
          loadTickets();
        } catch (replyError) {
          setError(replyError instanceof Error ? replyError.message : 'Unable to add reply');
        } finally {
          setActiveAction(null);
        }
      })();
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
    startTransition(() => {
      void (async () => {
        try {
          const response = await requestJson<{ ticket: HelpdeskTicketDetail }>(
            `/api/tenant/helpdesk/tickets/${selectedTicketId}/status`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                status: statusDraft
              })
            }
          );
          setSelectedTicket(response.ticket);
          setStatusMessage('Ticket status updated.');
          loadTickets();
        } catch (statusError) {
          setError(statusError instanceof Error ? statusError.message : 'Unable to update status');
        } finally {
          setActiveAction(null);
        }
      })();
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
    startTransition(() => {
      void (async () => {
        try {
          const response = await requestJson<{ ticket: HelpdeskTicketDetail }>(
            `/api/tenant/helpdesk/tickets/${selectedTicketId}/priority`,
            {
              method: 'PATCH',
              body: JSON.stringify({
                priority: priorityDraft
              })
            }
          );
          setSelectedTicket(response.ticket);
          setStatusMessage('Ticket priority updated.');
          loadTickets();
        } catch (priorityError) {
          setError(
            priorityError instanceof Error ? priorityError.message : 'Unable to update priority'
          );
        } finally {
          setActiveAction(null);
        }
      })();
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
    startTransition(() => {
      void (async () => {
        try {
          const response = await requestJson<{ ticket: HelpdeskTicketDetail }>(
            `/api/tenant/helpdesk/tickets/${selectedTicketId}/close`,
            {
              method: 'POST'
            }
          );
          setSelectedTicket(response.ticket);
          setStatusDraft(response.ticket.status);
          setPriorityDraft(response.ticket.priority);
          setStatusMessage('Ticket closed.');
          loadTickets();
        } catch (closeError) {
          setError(closeError instanceof Error ? closeError.message : 'Unable to close ticket');
        } finally {
          setActiveAction(null);
        }
      })();
    });
  };

  const openTicketDetail = useCallback((ticketId: string) => {
    if (selectedTicketId !== ticketId) {
      setLoadingTicketId(ticketId);
      setSelectedTicketId(ticketId);
      loadTicketDetail(ticketId);
    }
    setIsDetailDrawerOpen(true);
  }, [loadTicketDetail, selectedTicketId]);

  useEffect(() => {
    const ticketId = new URL(window.location.href).searchParams.get('ticketId');
    if (ticketId) {
      openTicketDetail(ticketId);
    }
  }, [openTicketDetail]);

  const ticketStats = useMemo(
    () => ({
      total: tickets.length,
      open: tickets.filter(
        (ticket) =>
          ticket.status === 'new' ||
          ticket.status === 'open' ||
          ticket.status === 'in_progress'
      ).length,
      closed: tickets.filter((ticket) => ticket.status === 'closed').length
    }),
    [tickets]
  );
  const isBusy = Boolean(activeAction) || detailPending || ticketsLoading;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 rounded-[2rem] border border-[color:var(--border)] bg-[linear-gradient(135deg,rgba(255,255,255,0.96),rgba(246,248,252,0.92))] px-6 py-6 shadow-sm">
        <div className="max-w-3xl space-y-2">
          <p className="section-label">Helpdesk</p>
          <h1 className="text-3xl font-semibold tracking-tight text-slate-900">{title}</h1>
          <p className="text-sm leading-7 text-[color:var(--text-muted)]">{description}</p>
        </div>
        {canCreate ? (
          <button
            type="button"
            onClick={() => {
              setCreateError(null);
              setCreateDrawerOpen(true);
            }}
            className="btn-primary"
            disabled={isBusy}
          >
            Create ticket
          </button>
        ) : null}
      </div>

      <HelpdeskStats
        total={ticketStats.total}
        open={ticketStats.open}
        closed={ticketStats.closed}
      />

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <HelpdeskTicketsSection
        title={title}
        description={description}
        categories={categories}
        filters={filters}
        tickets={tickets}
        selectedTicketId={selectedTicketId}
        activeAction={activeAction}
        isBusy={isBusy}
        ticketsLoading={ticketsLoading}
        detailPending={detailPending}
        loadingTicketId={loadingTicketId}
        onRefresh={() => {
          loadTickets('refresh');
        }}
        onFiltersChange={setFilters}
        onApplyFilters={() => {
          setAppliedFilters(filters);
          loadTickets('refresh', filters);
        }}
        onResetFilters={() => {
          const next: HelpdeskTicketFilters = {
            search: '',
            status: '',
            priority: '',
            categoryId: ''
          };
          setFilters(next);
          setAppliedFilters(next);
          loadTickets('refresh', next);
        }}
        onOpenTicketDetail={openTicketDetail}
      />

      {canCreate ? (
        <HelpdeskCreateTicketDrawer
          isOpen={createDrawerOpen}
          onClose={() => {
            setCreateDrawerOpen(false);
            setCreateError(null);
            setCreateFiles([]);
          }}
          categories={categories}
          createForm={createForm}
          error={createError}
          activeAction={activeAction}
          isBusy={isBusy}
          onCreateFormChange={updateCreateForm}
          onCreateFilesChange={updateCreateFiles}
          createFiles={createFiles}
          onRemoveCreateFile={removeCreateFile}
          onCreateTicket={createTicket}
        />
      ) : null}

      <HelpdeskTicketDetailDrawer
        canManage={canManage}
        isOpen={isDetailDrawerOpen}
        selectedTicketId={selectedTicketId}
        selectedTicket={selectedTicket}
        detailPending={detailPending}
        statusDraft={statusDraft}
        priorityDraft={priorityDraft}
        replyMessage={replyMessage}
        replyFilePreviews={replyFilePreviews}
        activeAction={activeAction}
        isBusy={isBusy}
        onClose={() => {
          setIsDetailDrawerOpen(false);
        }}
        onStatusDraftChange={setStatusDraft}
        onPriorityDraftChange={setPriorityDraft}
        onUpdateStatus={updateStatus}
        onUpdatePriority={updatePriority}
        onCloseTicket={closeTicket}
        onReplyMessageChange={setReplyMessage}
        onReplyFilesChange={updateReplyFiles}
        onRemoveReplyFile={removeReplyFile}
        onAddReply={addReply}
      />
    </div>
  );
}
