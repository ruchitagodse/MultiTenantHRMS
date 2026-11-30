'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type {
  getAttendanceCorrectionRequestForReview,
  listReviewableAttendanceCorrectionRequests
} from '@/modules/attendance';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { TableLoading } from '@/components/ui/table-loading';
import { StatCard } from '@/components/ui/workspace-primitives';
import { AttendancePagination } from '@/components/attendance/attendance-pagination';
import {
  formatDisplayDate,
  formatDisplayDateTimeInTimeZone,
  type DateDisplaySettings
} from '@/shared/config/date-display';

type CorrectionRequestList = Awaited<ReturnType<typeof listReviewableAttendanceCorrectionRequests>>;
type CorrectionRequestSummary = CorrectionRequestList['requests'][number];
type CorrectionRequestDetail = Awaited<ReturnType<typeof getAttendanceCorrectionRequestForReview>>;
type CorrectionRequestHistory = NonNullable<CorrectionRequestDetail['history']>[number];
type CorrectionStatus = CorrectionRequestSummary['status'] | 'all';
type CorrectionSnapshot = NonNullable<CorrectionRequestDetail['requestedSnapshot']>;

type AttendanceCorrectionReviewWorkspaceProps = {
  initialData: CorrectionRequestList;
  title: string;
  subtitle: string;
};

const requestJson = async <T,>(input: RequestInfo, init?: RequestInit): Promise<T> => {
  const headers = new Headers(init?.headers);
  headers.set('Content-Type', 'application/json');

  const response = await fetch(input, {
    ...init,
    credentials: 'include',
    headers
  });
  const payload: unknown = await response.json().catch(() => null);
  const errorPayload = payload as { error?: { message?: string } } | null;

  if (!response.ok) {
    throw new Error(errorPayload?.error?.message ?? 'Request failed');
  }

  return payload as T;
};

const statusClassName = (status: CorrectionRequestSummary['status']) => {
  switch (status) {
    case 'approved':
      return 'bg-emerald-50 text-emerald-700';
    case 'rejected':
      return 'bg-rose-50 text-rose-700';
    default:
      return 'bg-amber-50 text-amber-700';
  }
};

function SnapshotPanel({
  title,
  snapshot,
  dateDisplaySettings
}: {
  title: string;
  snapshot: CorrectionSnapshot | null;
  dateDisplaySettings: DateDisplaySettings;
}) {
  const breaks = snapshot?.breaks ?? [];
  const formatDateTime = (value: string | null | undefined) =>
    value ? formatDisplayDateTimeInTimeZone(value, 'Asia/Calcutta', '--', dateDisplaySettings) : '--';

  return (
    <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-white p-4">
      <p className="section-label">{title}</p>
      <div className="mt-4 space-y-3 text-sm">
        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-3 border-b border-[color:var(--border)] pb-2">
          <span className="text-[color:var(--text-muted)]">Login</span>
          <strong className="text-right text-slate-900">{formatDateTime(snapshot?.loginAt)}</strong>
        </div>
        <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] items-start gap-3 border-b border-[color:var(--border)] pb-2">
          <span className="text-[color:var(--text-muted)]">Logout</span>
          <strong className="text-right text-slate-900">{formatDateTime(snapshot?.logoutAt)}</strong>
        </div>
        <div>
          <p className="font-semibold text-slate-900">Breaks</p>
          {breaks.length ? (
            <div className="mt-2 space-y-2">
              {breaks.map((attendanceBreak, index) => (
                <div
                  key={`${attendanceBreak.id ?? 'break'}-${String(index)}`}
                  className="rounded-xl bg-[color:var(--surface-muted)] px-3 py-2"
                >
                  <div className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-3">
                    <span>Break {index + 1}</span>
                    <span className="text-right whitespace-nowrap">
                      {formatDateTime(attendanceBreak.breakStartAt)} – {formatDateTime(attendanceBreak.breakEndAt)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-2 text-[color:var(--text-muted)]">No breaks recorded.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function EditCorrectionDetails({
  request,
  dateDisplaySettings,
  mode,
  history,
  selectedRequestId,
  onSelectHistoryRequest,
  rejectRemarks,
  actionPending,
  onRejectRemarksChange,
  onReject,
  onApprove,
  onClose
}: {
  request: CorrectionRequestDetail;
  dateDisplaySettings: DateDisplaySettings;
  mode: 'view' | 'edit';
  history: CorrectionRequestHistory[];
  selectedRequestId: string;
  onSelectHistoryRequest: (request: CorrectionRequestHistory) => void;
  rejectRemarks: string;
  actionPending: boolean;
  onRejectRemarksChange: (value: string) => void;
  onReject: () => void;
  onApprove: () => void;
  onClose: () => void;
}) {
  const formatTime = (value: string | null | undefined) =>
    value
      ? new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Calcutta',
          hour: 'numeric',
          minute: '2-digit'
        }).format(new Date(value))
      : '--';
  const formatSubmittedAt = (value: string) =>
    formatDisplayDateTimeInTimeZone(value, 'Asia/Calcutta', '--', dateDisplaySettings);
  const formatBreakRange = (breakStartAt: string | null | undefined, breakEndAt: string | null | undefined) =>
    breakStartAt && breakEndAt ? `${formatTime(breakStartAt)}–${formatTime(breakEndAt)}` : '--';
  const original = request.originalSnapshot;
  const requested = request.requestedSnapshot;
  const loginBefore = formatTime(original?.loginAt);
  const loginAfter = formatTime(requested?.loginAt);
  const logoutBefore = formatTime(original?.logoutAt);
  const logoutAfter = formatTime(requested?.logoutAt);
  const originalBreaks = original?.breaks ?? [];
  const requestedBreaks = requested?.breaks ?? [];
  const breakRows = Array.from({ length: Math.max(originalBreaks.length, requestedBreaks.length, 1) }, (_, index) => {
    const before = formatBreakRange(originalBreaks[index]?.breakStartAt, originalBreaks[index]?.breakEndAt);
    const after = formatBreakRange(requestedBreaks[index]?.breakStartAt, requestedBreaks[index]?.breakEndAt);

    return {
      label: `Break ${index + 1}`,
      before,
      after,
      changed: before !== after
    };
  });
  const requestedChangeRows = [
    {
      label: 'Login',
      before: loginBefore,
      after: loginAfter,
      changed: loginBefore !== loginAfter
    },
    {
      label: 'Logout',
      before: logoutBefore,
      after: logoutAfter,
      changed: logoutBefore !== logoutAfter
    },
    ...breakRows
  ];
  const initials = request.employee.displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <p className="section-label">{mode === 'edit' ? 'Edit correction' : 'View correction'}</p>
        <button type="button" onClick={onClose} disabled={actionPending} aria-label="Close edit correction" className="flex h-8 w-8 items-center justify-center rounded-full border border-[color:var(--border)] text-lg leading-none text-slate-600 transition hover:bg-[color:var(--surface-muted)] disabled:cursor-not-allowed disabled:opacity-60">
          ×
        </button>
      </div>
      <div className="flex items-center gap-3 border-b border-[color:var(--border)] pb-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-700">
          {initials}
        </span>
        <div>
          <p className="font-semibold text-slate-900">{request.employee.displayName}</p>
          <p className="text-sm text-[color:var(--text-muted)]">
            {request.employee.employeeCode ?? request.employee.id} · {formatDisplayDate(request.businessDateKey, '--', dateDisplaySettings)}
          </p>
        </div>
      </div>

      {mode === 'view' && history.length > 1 ? (
        <div className="border-b border-[color:var(--border)] pb-4">
          <div className="flex items-center justify-between gap-3">
            <p className="section-label">Requests for this date</p>
            <span className="text-xs text-[color:var(--text-muted)]">{history.length} requests</span>
          </div>
          <div className={`mt-3 space-y-2 ${history.length >= 3 ? 'max-h-64 overflow-y-auto pr-1 modal-scrollbar' : ''}`}>
            {history.map((historyRequest) => (
              <button
                key={historyRequest.id}
                type="button"
                onClick={() => { onSelectHistoryRequest(historyRequest); }}
                className={`w-full rounded-xl border px-3 py-2 text-left transition ${historyRequest.id === selectedRequestId ? 'border-blue-400 bg-blue-50' : 'border-[color:var(--border)] bg-white hover:bg-[color:var(--surface-muted)]'}`}
              >
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-semibold text-slate-900">Request #{historyRequest.requestNumber}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${statusClassName(historyRequest.status)}`}>
                    {historyRequest.status}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[color:var(--text-muted)]">Submitted {formatSubmittedAt(historyRequest.submittedAt)}</p>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div>
        <p className="section-label">Requested change</p>
        <div className="mt-3 overflow-hidden rounded-2xl border border-[color:var(--border)]">
          <div className="grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)] bg-[color:var(--surface-muted)] px-3 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-soft)]">
            <span />
            <span>Before</span>
            <span>After</span>
          </div>
          {requestedChangeRows.map(({ label, before, after, changed }) => (
            <div
              key={label}
              className={`grid grid-cols-[5.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2 border-t border-[color:var(--border)] px-3 py-3 text-sm ${changed ? 'bg-amber-100' : 'bg-white'}`}
            >
              <span className="font-medium text-slate-700">{label}</span>
              <span className={`whitespace-nowrap ${changed ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{before}</span>
              <span className={`whitespace-nowrap font-semibold ${changed ? 'text-amber-800' : 'text-slate-900'}`}>{after}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="border-b border-[color:var(--border)] pb-4">
        <p className="section-label">Employee reason</p>
        <p className="mt-2 text-sm leading-6 text-slate-900">{request.employeeReason}</p>
      </div>

      {mode === 'edit' ? (
        <>
          <label className="block text-sm font-semibold text-slate-800">
            Decline reason
            <textarea
              value={rejectRemarks}
              onChange={(event) => { onRejectRemarksChange(event.target.value); }}
              placeholder="Explain why this is being declined"
              className="mt-2 min-h-24 w-full rounded-2xl border border-[color:var(--border)] px-3 py-2 text-sm"
            />
          </label>
          <div className="flex flex-wrap justify-end gap-3">
            <button type="button" onClick={onReject} disabled={actionPending} className="btn-secondary !border-rose-300 !text-rose-700 disabled:cursor-not-allowed disabled:opacity-60">
              {actionPending ? 'Working...' : 'Decline'}
            </button>
            <button type="button" onClick={onApprove} disabled={actionPending} className="btn-accent disabled:cursor-not-allowed disabled:opacity-60">
              {actionPending ? 'Working...' : 'Approve'}
            </button>
          </div>
        </>
      ) : request.status === 'rejected' && request.hrRemarks ? (
        <div className="border-t border-[color:var(--border)] pt-4 text-sm text-rose-800">
          <p className="section-label">Decline remarks</p>
          <p className="mt-2">{request.hrRemarks}</p>
        </div>
      ) : null}
    </div>
  );
}

export function AttendanceCorrectionReviewWorkspace({
  initialData,
  title,
  subtitle
}: AttendanceCorrectionReviewWorkspaceProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isTransitionPending, startTransition] = useTransition();
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();
  const dateDisplaySettings: DateDisplaySettings = tenantDateTimeSettings;
  const formatDateTime = (value: string | null | undefined) =>
    value ? formatDisplayDateTimeInTimeZone(value, 'Asia/Calcutta', '--', dateDisplaySettings) : '--';
  const [requests, setRequests] = useState(initialData.requests);
  const [pagination, setPagination] = useState(initialData.pagination);
  const [summary, setSummary] = useState(initialData.summary);
  const [search, setSearch] = useState(searchParams.get('search') ?? '');
  const [fromDate, setFromDate] = useState(searchParams.get('fromDate') ?? '');
  const [toDate, setToDate] = useState(searchParams.get('toDate') ?? '');
  const [status, setStatus] = useState<CorrectionStatus>(() => {
    const value = searchParams.get('status');
    return value === 'approved' || value === 'rejected' || value === 'all' ? value : 'pending';
  });
  const [selectedRequestSummary, setSelectedRequestSummary] = useState<CorrectionRequestSummary | null>(null);
  const [selectedRequest, setSelectedRequest] = useState<CorrectionRequestDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<'view' | 'edit'>('view');
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [actionPending, setActionPending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmationAction, setConfirmationAction] = useState<'approve' | 'reject' | null>(null);
  const [discardEditConfirmationOpen, setDiscardEditConfirmationOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const viewTriggerRef = useRef<HTMLButtonElement | null>(null);
  const detailRequestSequenceRef = useRef(0);

  useEffect(() => {
    const value = searchParams.get('status');
    const nextStatus: CorrectionStatus = value === 'approved' || value === 'rejected' || value === 'all' ? value : 'pending';
    setStatus((current) => (current === nextStatus ? current : nextStatus));
  }, [searchParams]);

  useEffect(() => {
    setRequests(initialData.requests);
    setPagination(initialData.pagination);
    setSummary(initialData.summary);
  }, [initialData]);

  useEffect(() => {
    setSearch(searchParams.get('search') ?? '');
    setFromDate(searchParams.get('fromDate') ?? '');
    setToDate(searchParams.get('toDate') ?? '');
  }, [searchParams]);

  useEffect(() => {
    if (!selectedRequestSummary) return;
    dialogRef.current?.focus();
  }, [selectedRequestSummary]);

  useEffect(() => {
    if (!selectedRequestSummary || actionPending) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (modalMode === 'edit') {
          setDiscardEditConfirmationOpen(true);
        } else {
          closeReviewDialog();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => { window.removeEventListener('keydown', handleKeyDown); };
  }, [actionPending, modalMode, selectedRequestSummary]);

  const closeReviewDialog = () => {
    if (actionPending) return;
    detailRequestSequenceRef.current += 1;
    setSelectedRequest(null);
    setSelectedRequestSummary(null);
    window.requestAnimationFrame(() => viewTriggerRef.current?.focus());
  };

  const requestEditClose = () => {
    if (actionPending) return;
    setDiscardEditConfirmationOpen(true);
  };

  const openRequestModal = async (request: CorrectionRequestSummary, mode: 'view' | 'edit', trigger?: HTMLButtonElement) => {
    if (trigger) viewTriggerRef.current = trigger;
    const requestSequence = detailRequestSequenceRef.current + 1;
    detailRequestSequenceRef.current = requestSequence;
    setSelectedRequestSummary(request);
    setSelectedRequest(null);
    setDetailLoading(true);
    setDetailError(null);
    setModalMode(mode);
    setRejectRemarks('');
    setError(null);
    setStatusMessage(null);
    try {
      const response = await requestJson<{ correctionRequest: CorrectionRequestDetail }>(
        `/api/tenant/attendance/corrections/${request.id}`
      );
      if (detailRequestSequenceRef.current !== requestSequence) return;
      setSelectedRequest(response.correctionRequest);
    } catch (detailCause) {
      if (detailRequestSequenceRef.current !== requestSequence) return;
      setDetailError(detailCause instanceof Error ? detailCause.message : 'Unable to load correction details.');
    } finally {
      if (detailRequestSequenceRef.current === requestSequence) setDetailLoading(false);
    }
  };

  const changeStatus = (nextStatus: CorrectionStatus) => {
    setStatus(nextStatus);
    const params = new URLSearchParams(searchParams.toString());
    if (nextStatus === 'pending') params.delete('status');
    else params.set('status', nextStatus);
    params.delete('page');
    startTransition(() => {
      router.replace(`${pathname}${params.toString() ? `?${params.toString()}` : ''}`, { scroll: false });
    });
  };

  const navigateWithQuery = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams.toString());
    Object.entries(updates).forEach(([key, value]) => {
      if (value) params.set(key, value);
      else params.delete(key);
    });
    startTransition(() => {
      router.replace(`${pathname}${params.toString() ? `?${params.toString()}` : ''}`, { scroll: false });
    });
  };

  const applyFilters = () => {
    navigateWithQuery({
      search: search.trim() || null,
      fromDate: fromDate || null,
      toDate: toDate || null,
      page: null
    });
  };

  const resetFilters = () => {
    setSearch('');
    setFromDate('');
    setToDate('');
    navigateWithQuery({ search: null, fromDate: null, toDate: null, page: null });
  };

  const changePage = (page: number) => { navigateWithQuery({ page: String(page) }); };
  const changePageSize = (pageSize: number) => { navigateWithQuery({ page: '1', pageSize: String(pageSize) }); };

  const pending = actionPending || isTransitionPending;

  const filteredRequests = useMemo(
    () =>
      status === 'all'
        ? requests
        : requests.filter((request) => request.status === status),
    [requests, status]
  );
  const selectedDateHistory = useMemo(() => {
    if (!selectedRequestSummary) {
      return [];
    }

    return requests
      .filter(
        (request) =>
          request.employee.id === selectedRequestSummary.employee.id &&
          request.businessDateKey === selectedRequestSummary.businessDateKey
      )
      .sort((first, second) => second.submittedAt.localeCompare(first.submittedAt));
  }, [requests, selectedRequestSummary]);

  const updateRequest = (updatedRequest: CorrectionRequestDetail) => {
    setRequests((current) =>
      current.map((request) => (
        request.id === updatedRequest.id
          ? {
              ...request,
              status: updatedRequest.status,
              submittedAt: updatedRequest.submittedAt,
              employeeReason: updatedRequest.employeeReason,
              hrRemarks: updatedRequest.hrRemarks
            }
          : request
      ))
    );
    setSelectedRequest(updatedRequest);
    setSelectedRequestSummary((current) => current ? {
      ...current,
      status: updatedRequest.status,
      submittedAt: updatedRequest.submittedAt,
      employeeReason: updatedRequest.employeeReason,
      hrRemarks: updatedRequest.hrRemarks
    } : current);
  };

  const runReviewAction = async (action: 'approve' | 'reject') => {
    if (!selectedRequest) {
      return;
    }

    if (action === 'reject' && !rejectRemarks.trim()) {
      setError('Decline reason is required.');
      return;
    }

    setActionPending(true);
    setConfirmationAction(null);
    setError(null);
    setStatusMessage(null);

    try {
      const response = await requestJson<{ correctionRequest: CorrectionRequestDetail }>(
        `/api/tenant/attendance/corrections/${selectedRequest.id}/${action === 'approve' ? 'approve' : 'reject'}`,
        {
          method: 'POST',
          body:
            action === 'reject'
              ? JSON.stringify({
                  hrRemarks: rejectRemarks
                })
              : JSON.stringify({})
        }
      );

      updateRequest(response.correctionRequest);
      setModalMode('view');
      setRejectRemarks('');
      setStatusMessage(action === 'approve' ? 'Correction approved.' : 'Correction declined.');
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Unable to review request.');
    } finally {
      setActionPending(false);
    }
  };

  const requestReviewAction = useCallback((action: 'approve' | 'reject') => {
    if (!selectedRequest || actionPending) return;
    if (action === 'reject' && !rejectRemarks.trim()) {
      setError('Decline reason is required.');
      return;
    }
    setConfirmationAction(action);
  }, [actionPending, rejectRemarks, selectedRequest]);

  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-4" aria-label="Correction request status cards">
        {([
          ['Pending', summary.pending, 'pending', 'warning'],
          ['Approved', summary.approved, 'approved', 'success'],
          ['Rejected', summary.rejected, 'rejected', 'warning'],
          ['All requests', summary.all, 'all', 'neutral']
        ] as const).map(([label, value, cardStatus, tone]) => (
          <StatCard
            key={label}
            label={label}
            value={value}
            hint={`Show ${label.toLowerCase()} attendance correction requests`}
            tone={tone}
            selected={status === cardStatus}
            onClick={() => {
              if (!pending) changeStatus(cardStatus);
            }}
          />
        ))}
      </div>
      <section className="surface-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="section-label">Attendance</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-[color:var(--text-muted)]">
              {subtitle}
            </p>
          </div>
        </div>

        {statusMessage ? <p className="feedback-success mt-4">{statusMessage}</p> : null}
        {error ? <p className="feedback-error mt-4">{error}</p> : null}

        <div className="mt-5 grid items-start gap-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]">
          <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
            Search
            <input value={search} disabled={pending} onChange={(event) => { setSearch(event.target.value); }} placeholder="Employee name or ID" className="control-input" />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
            From date
            <FormattedDateInput value={fromDate} disabled={pending} onChange={(event) => { setFromDate(event.target.value); }} className="control-input" aria-label="From date" settings={dateDisplaySettings} />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
            To date
            <FormattedDateInput value={toDate} disabled={pending} onChange={(event) => { setToDate(event.target.value); }} className="control-input" aria-label="To date" settings={dateDisplaySettings} />
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-start gap-2">
          <button type="button" onClick={applyFilters} disabled={pending} className="btn-primary whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60">Apply</button>
          <button type="button" onClick={resetFilters} disabled={pending} className="btn-secondary whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60">Reset</button>
        </div>

        <div className="table-shell relative mt-6 overflow-x-auto" aria-busy={pending}>
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-[color:var(--surface-muted)] text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
              <tr>
                <th scope="col" className="w-16 px-4 py-3">Sr.</th>
                <th scope="col" className="px-4 py-3">Employee ID</th>
                <th scope="col" className="px-4 py-3">Name</th>
                <th scope="col" className="px-4 py-3">Date</th>
                <th scope="col" className="px-4 py-3">Request</th>
                <th scope="col" className="px-4 py-3">Status</th>
                <th scope="col" className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredRequests.length ? filteredRequests.map((request, index) => (
                <tr key={request.id} className="border-t border-[color:var(--border)] align-middle">
                  <td className="px-4 py-3 text-[color:var(--text-muted)]">{(pagination.page - 1) * pagination.pageSize + index + 1}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900"><Link href={`/app/attendance?employeeId=${encodeURIComponent(request.employee.id)}`} className="hover:underline">{request.employee.employeeCode ?? request.employee.id}</Link></td>
                  <td className="px-4 py-3 text-[color:var(--text-muted)]"><Link href={`/app/attendance?employeeId=${encodeURIComponent(request.employee.id)}`} className="hover:underline">{request.employee.displayName}</Link></td>
                  <td className="px-4 py-3 text-[color:var(--text-muted)]">{formatDisplayDate(request.businessDateKey, '--', dateDisplaySettings)}</td>
                  <td className="px-4 py-3 font-semibold text-slate-900">#{request.requestNumber}</td>
                  <td className="px-4 py-3"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${statusClassName(request.status)}`}>{request.status}</span></td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <button ref={viewTriggerRef} type="button" onClick={(event) => openRequestModal(request, 'view', event.currentTarget)} className="rounded-full border border-[color:var(--border)] px-3 py-1 text-sm font-semibold text-[color:var(--brand-strong)] transition hover:bg-[color:var(--surface-muted)]">View</button>
                      {request.status === 'pending' ? (
                        <button type="button" onClick={(event) => openRequestModal(request, 'edit', event.currentTarget)} className="btn-secondary !rounded-full !px-3 !py-1 text-sm">Edit</button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-sm text-[color:var(--text-muted)]">No correction requests found for this status.</td></tr>
              )}
            </tbody>
          </table>
          <TableLoading pending={pending} />
        </div>
        <AttendancePagination
          start={pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.pageSize + 1}
          end={Math.min(pagination.page * pagination.pageSize, pagination.total)}
          total={pagination.total}
          page={pagination.page}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          pending={pending}
          onPageChange={changePage}
          onPageSizeChange={changePageSize}
        />
      </section>

      {selectedRequestSummary ? (
        <>
        <button type="button" aria-label={modalMode === 'edit' ? 'Close correction editor' : 'Close correction viewer'} className="app-drawer-backdrop !z-[90]" onClick={modalMode === 'edit' ? requestEditClose : closeReviewDialog} />
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="correction-review-title">
          <div ref={dialogRef} tabIndex={-1} className="max-h-[calc(100vh-2rem)] w-full max-w-xl overflow-hidden rounded-[1.5rem] bg-white shadow-2xl">
            <div className="max-h-[calc(100vh-2rem)] overflow-y-auto overscroll-contain p-5 modal-scrollbar">
            <div className="hidden">
              <div>
                <p className="section-label">{modalMode === 'edit' ? 'Edit correction' : 'Correction audit'}</p>
                <h2 id="correction-review-title" className="mt-2 text-xl font-semibold text-slate-900">
                  {formatDisplayDate(selectedRequestSummary.businessDateKey, '--', dateDisplaySettings)}
                </h2>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {selectedRequestSummary.employee.displayName} |{' '}
                  {selectedRequestSummary.employee.employeeCode ?? selectedRequestSummary.employee.id}
                </p>
              </div>
              <button
                type="button"
                onClick={closeReviewDialog}
                disabled={actionPending}
                aria-label={modalMode === 'edit' ? 'Cancel correction edit' : 'Close correction review'}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[color:var(--border)] text-lg leading-none text-slate-600 transition hover:bg-[color:var(--surface-muted)]"
              >
                ×
              </button>
            </div>

            {error ? <p className="feedback-error mb-4">{error}</p> : null}
            {statusMessage ? <p className="feedback-success mb-4">{statusMessage}</p> : null}

            {(
              detailLoading ? (
                <div className="relative mt-5 min-h-64 rounded-[1.25rem] border border-[color:var(--border)] bg-white">
                  <TableLoading pending />
                </div>
              ) : detailError ? (
                <p className="feedback-error mt-5">{detailError}</p>
              ) : selectedRequest ? (
                <div className="mt-5">
                  <EditCorrectionDetails
                    request={selectedRequest}
                    dateDisplaySettings={dateDisplaySettings}
                    mode={modalMode}
                    history={selectedRequest.history ?? []}
                    selectedRequestId={selectedRequestSummary.id}
                    onSelectHistoryRequest={(request) => { void openRequestModal(request, modalMode); }}
                    rejectRemarks={rejectRemarks}
                    actionPending={actionPending}
                    onRejectRemarksChange={setRejectRemarks}
                    onReject={() => { requestReviewAction('reject'); }}
                    onApprove={() => { requestReviewAction('approve'); }}
                    onClose={closeReviewDialog}
                  />
                </div>
              ) : null
            )}

            <div className="hidden">
              <div className={modalMode === 'edit' ? 'hidden' : 'space-y-3'}>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="section-label">History for this date only</p>
                  <span className="text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
                    {selectedDateHistory.length} request{selectedDateHistory.length === 1 ? '' : 's'}
                  </span>
                </div>
                {selectedDateHistory.map((request) => (
                  <button
                    key={request.id}
                    type="button"
                    onClick={() => {
                      void openRequestModal(request, modalMode);
                    }}
                    className={`w-full rounded-[1rem] border p-3 text-left text-sm transition ${
                      request.id === selectedRequestSummary.id
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-[color:var(--border)] bg-white hover:bg-[color:var(--surface-muted)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        Request #{request.requestNumber}
                      </span>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] ${statusClassName(
                          request.status
                        )}`}
                      >
                        {request.status}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                      Submitted {formatDateTime(request.submittedAt)}
                    </p>
                    {request.hrRemarks ? (
                      <p className="mt-2 text-xs text-[color:var(--text-muted)]">
                        Remarks: {request.hrRemarks}
                      </p>
                    ) : null}
                  </button>
                ))}
              </div>

              <div>
                {detailLoading ? (
                  <div className="relative min-h-64 rounded-[1.25rem] border border-[color:var(--border)] bg-white">
                    <TableLoading pending />
                  </div>
                ) : detailError ? (
                  <p className="feedback-error">{detailError}</p>
                ) : selectedRequest ? (
                <>
                <div className="grid gap-4 xl:grid-cols-2">
                  <SnapshotPanel
                    title="Existing attendance"
                    snapshot={selectedRequest.originalSnapshot}
                    dateDisplaySettings={dateDisplaySettings}
                  />
                  <SnapshotPanel
                    title="Requested correction"
                    snapshot={selectedRequest.requestedSnapshot}
                    dateDisplaySettings={dateDisplaySettings}
                  />
                </div>
                {selectedRequest.finalSnapshot ? (
                  <div className="mt-4">
                    <SnapshotPanel
                      title="Final approved attendance"
                      snapshot={selectedRequest.finalSnapshot}
                      dateDisplaySettings={dateDisplaySettings}
                    />
                  </div>
                ) : null}

                <div className="mt-4 rounded-[1.25rem] bg-[color:var(--surface-muted)] p-4">
                  <p className="section-label">Employee reason</p>
                  <p className="mt-2 text-sm leading-7 text-slate-900">{selectedRequest.employeeReason}</p>
                </div>

                {selectedRequest.status === 'rejected' && selectedRequest.hrRemarks ? (
                  <div className="mt-4 rounded-[1.25rem] bg-rose-50 p-4 text-sm text-rose-800">
                    <strong>Decline remarks:</strong> {selectedRequest.hrRemarks}
                  </div>
                ) : null}

                {modalMode === 'edit' && selectedRequest.status === 'pending' ? (
                  <div className="mt-5">
                    <label className="block text-sm font-semibold text-slate-800">
                      Decline reason
                      <textarea
                        value={rejectRemarks}
                        onChange={(event) => {
                          setRejectRemarks(event.target.value);
                        }}
                        className="mt-2 min-h-24 w-full rounded-2xl border border-[color:var(--border)] px-3 py-2 text-sm"
                      />
                    </label>
                    <div className="mt-4 flex flex-wrap justify-end gap-3">
                      <button
                        type="button"
                        onClick={() => { requestReviewAction('reject'); }}
                        disabled={actionPending}
                        className="rounded-2xl border border-rose-200 px-5 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {actionPending ? 'Working...' : 'Decline'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { requestReviewAction('approve'); }}
                        disabled={actionPending}
                        className="btn-accent disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {actionPending ? 'Working...' : 'Approve'}
                      </button>
                    </div>
                  </div>
                ) : null}
                </>
                ) : null}
              </div>
            </div>
            </div>
          </div>
        </div>
        </>
      ) : null}
      <ConfirmModal
        open={Boolean(confirmationAction)}
        title={confirmationAction === 'approve' ? 'Approve correction request?' : 'Decline correction request?'}
        message={<p>{confirmationAction === 'approve' ? 'The requested attendance will be applied and recorded in the audit trail.' : 'This request will be declined and the employee will be notified.'}</p>}
        confirmLabel={confirmationAction === 'approve' ? 'Approve' : 'Decline'}
        confirmButtonClassName={confirmationAction === 'approve' ? 'btn-primary' : 'btn-secondary !border-rose-200 !text-rose-700'}
        pending={actionPending}
        onConfirm={() => { if (confirmationAction) void runReviewAction(confirmationAction); }}
        onCancel={() => { if (!actionPending) setConfirmationAction(null); }}
      />
      <ConfirmModal
        open={discardEditConfirmationOpen}
        title="Discard correction changes?"
        message={<p>Your edit will be closed and any decline-reason changes will be lost.</p>}
        confirmLabel="Discard changes"
        confirmButtonClassName="btn-secondary !border-rose-200 !text-rose-700"
        pending={actionPending}
        onConfirm={() => {
          setDiscardEditConfirmationOpen(false);
          closeReviewDialog();
        }}
        onCancel={() => {
          if (!actionPending) setDiscardEditConfirmationOpen(false);
        }}
      />
    </>
  );
}
