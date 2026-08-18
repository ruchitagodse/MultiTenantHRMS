'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type { listReviewableAttendanceCorrectionRequests } from '@/modules/attendance';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import { FormattedDateInput } from '@/components/shared/formatted-date-input';
import { ConfirmModal } from '@/components/ui/confirm-modal';
import { TableLoading } from '@/components/ui/table-loading';
import { AttendancePagination } from '@/components/attendance/attendance-pagination';
import {
  formatDisplayDate,
  formatDisplayDateTimeInTimeZone,
  type DateDisplaySettings
} from '@/shared/config/date-display';

type CorrectionRequestList = Awaited<ReturnType<typeof listReviewableAttendanceCorrectionRequests>>;
type CorrectionRequest = CorrectionRequestList['requests'][number];
type CorrectionStatus = CorrectionRequest['status'] | 'all';
type CorrectionSnapshot = NonNullable<CorrectionRequest['requestedSnapshot']>;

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

const statusClassName = (status: CorrectionRequest['status']) => {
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
  const formatDateTime = (value: string | null | undefined) =>
    value ? formatDisplayDateTimeInTimeZone(value, 'Asia/Calcutta', '--', dateDisplaySettings) : '--';

  return (
    <div className="rounded-[1.25rem] border border-[color:var(--border)] bg-white p-4">
      <p className="section-label">{title}</p>
      <div className="mt-4 space-y-3 text-sm">
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] pb-2">
          <span className="text-[color:var(--text-muted)]">Login</span>
          <strong className="text-right text-slate-900">{formatDateTime(snapshot?.loginAt)}</strong>
        </div>
        <div className="flex items-start justify-between gap-4 border-b border-[color:var(--border)] pb-2">
          <span className="text-[color:var(--text-muted)]">Logout</span>
          <strong className="text-right text-slate-900">{formatDateTime(snapshot?.logoutAt)}</strong>
        </div>
        <div>
          <p className="font-semibold text-slate-900">Breaks</p>
          {snapshot?.breaks.length ? (
            <div className="mt-2 space-y-2">
              {snapshot.breaks.map((attendanceBreak, index) => (
                <div
                  key={`${attendanceBreak.id ?? 'break'}-${String(index)}`}
                  className="rounded-xl bg-[color:var(--surface-muted)] px-3 py-2"
                >
                  <p>
                    Break {index + 1}: {formatDateTime(attendanceBreak.breakStartAt)}
                  </p>
                  <p>End: {formatDateTime(attendanceBreak.breakEndAt)}</p>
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
  const [selectedRequest, setSelectedRequest] = useState<CorrectionRequest | null>(null);
  const [modalMode, setModalMode] = useState<'view' | 'edit'>('view');
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [actionPending, setActionPending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmationAction, setConfirmationAction] = useState<'approve' | 'reject' | null>(null);
  const [discardEditConfirmationOpen, setDiscardEditConfirmationOpen] = useState(false);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const viewTriggerRef = useRef<HTMLButtonElement | null>(null);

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
    if (!selectedRequest) return;
    dialogRef.current?.focus();
  }, [selectedRequest]);

  useEffect(() => {
    if (!selectedRequest || actionPending) return;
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
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [actionPending, modalMode, selectedRequest]);

  const closeReviewDialog = () => {
    if (actionPending) return;
    setSelectedRequest(null);
    window.requestAnimationFrame(() => viewTriggerRef.current?.focus());
  };

  const requestEditClose = () => {
    if (actionPending) return;
    setDiscardEditConfirmationOpen(true);
  };

  const openRequestModal = (request: CorrectionRequest, mode: 'view' | 'edit', trigger?: HTMLButtonElement) => {
    if (trigger) viewTriggerRef.current = trigger;
    setSelectedRequest(request);
    setModalMode(mode);
    setRejectRemarks('');
    setError(null);
    setStatusMessage(null);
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

  const changePage = (page: number) => navigateWithQuery({ page: String(page) });
  const changePageSize = (pageSize: number) => navigateWithQuery({ page: '1', pageSize: String(pageSize) });

  const pending = actionPending || isTransitionPending;

  const filteredRequests = useMemo(
    () =>
      status === 'all'
        ? requests
        : requests.filter((request) => request.status === status),
    [requests, status]
  );
  const requestNumberById = useMemo(() => {
    const groupedRequests = new Map<string, CorrectionRequest[]>();

    for (const request of requests) {
      const key = `${request.employee.id}:${request.businessDateKey}`;
      const group = groupedRequests.get(key) ?? [];
      group.push(request);
      groupedRequests.set(key, group);
    }

    const requestNumbers = new Map<string, number>();

    for (const group of groupedRequests.values()) {
      group
        .slice()
        .sort((first, second) => first.submittedAt.localeCompare(second.submittedAt))
        .forEach((request, index) => {
          requestNumbers.set(request.id, index + 1);
        });
    }

    return requestNumbers;
  }, [requests]);
  const selectedDateHistory = useMemo(() => {
    if (!selectedRequest) {
      return [];
    }

    return requests
      .filter(
        (request) =>
          request.employee.id === selectedRequest.employee.id &&
          request.businessDateKey === selectedRequest.businessDateKey
      )
      .sort((first, second) => first.submittedAt.localeCompare(second.submittedAt));
  }, [requests, selectedRequest]);

  const updateRequest = (updatedRequest: CorrectionRequest) => {
    setRequests((current) =>
      current.map((request) => (request.id === updatedRequest.id ? updatedRequest : request))
    );
    setSelectedRequest(updatedRequest);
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
      const response = await requestJson<{ correctionRequest: CorrectionRequest }>(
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
      <section className="surface-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="section-label">Attendance</p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
            <p className="mt-3 max-w-3xl text-sm leading-7 text-[color:var(--text-muted)]">
              {subtitle}
            </p>
          </div>
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Correction request status">
            {(['pending', 'approved', 'rejected', 'all'] as CorrectionStatus[]).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={status === item}
                onClick={() => changeStatus(item)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] transition ${
                  status === item
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-[color:var(--border)] bg-white text-slate-700 hover:bg-[color:var(--surface-muted)]'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </div>

        {statusMessage ? <p className="feedback-success mt-4">{statusMessage}</p> : null}
        {error ? <p className="feedback-error mt-4">{error}</p> : null}

        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Correction request summary">
          {([
            ['Pending', summary.pending, 'text-amber-700'],
            ['Approved', summary.approved, 'text-emerald-700'],
            ['Rejected', summary.rejected, 'text-rose-700'],
            ['All requests', summary.all, 'text-slate-900']
          ] as const).map(([label, value, color]) => (
            <div key={label} className="rounded-[1.25rem] border border-[color:var(--border)] bg-white px-4 py-3">
              <p className="section-label">{label}</p>
              <p className={`mt-2 text-2xl font-semibold ${color}`}>{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-5 grid gap-3 lg:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))_auto_auto]">
          <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
            Search
            <input value={search} disabled={pending} onChange={(event) => setSearch(event.target.value)} placeholder="Employee name or ID" className="control-input" />
          </label>
          <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
            From date
            <FormattedDateInput value={fromDate} disabled={pending} onChange={(event) => setFromDate(event.target.value)} className="control-input" aria-label="From date" settings={dateDisplaySettings} />
          </label>
          <label className="grid gap-1 text-xs font-semibold uppercase tracking-[0.1em] text-[color:var(--text-muted)]">
            To date
            <FormattedDateInput value={toDate} disabled={pending} onChange={(event) => setToDate(event.target.value)} className="control-input" aria-label="To date" settings={dateDisplaySettings} />
          </label>
          <button type="button" onClick={applyFilters} disabled={pending} className="btn-primary self-end disabled:cursor-not-allowed disabled:opacity-60">Apply</button>
          <button type="button" onClick={resetFilters} disabled={pending} className="btn-secondary self-end disabled:cursor-not-allowed disabled:opacity-60">Reset</button>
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
                  <td className="px-4 py-3 font-semibold text-slate-900">#{requestNumberById.get(request.id) ?? 1}</td>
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

      {selectedRequest ? (
        <>
        <button type="button" aria-label={modalMode === 'edit' ? 'Close correction editor' : 'Close correction viewer'} className="app-drawer-backdrop !z-[90]" onClick={modalMode === 'edit' ? requestEditClose : closeReviewDialog} />
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/45 p-4" role="dialog" aria-modal="true" aria-labelledby="correction-review-title">
          <div ref={dialogRef} tabIndex={-1} className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[1.5rem] bg-white p-6 shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="section-label">{modalMode === 'edit' ? 'Edit correction' : 'Correction audit'}</p>
                <h2 id="correction-review-title" className="mt-2 text-xl font-semibold text-slate-900">
                  {formatDisplayDate(selectedRequest.businessDateKey, '--', dateDisplaySettings)}
                </h2>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {selectedRequest.employee.displayName} |{' '}
                  {selectedRequest.employee.employeeCode ?? selectedRequest.employee.id}
                </p>
              </div>
              <button
                type="button"
                onClick={closeReviewDialog}
                disabled={actionPending}
                aria-label={modalMode === 'edit' ? 'Cancel correction edit' : 'Close correction review'}
                className="rounded-full border border-[color:var(--border)] px-3 py-1 text-sm font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
              >
                {modalMode === 'edit' ? 'Cancel' : 'Close'}
              </button>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[21rem_minmax(0,1fr)]">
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
                      setSelectedRequest(request);
                      setRejectRemarks('');
                      setError(null);
                      setStatusMessage(null);
                    }}
                    className={`w-full rounded-[1rem] border p-3 text-left text-sm transition ${
                      request.id === selectedRequest.id
                        ? 'border-slate-900 bg-slate-50'
                        : 'border-[color:var(--border)] bg-white hover:bg-[color:var(--surface-muted)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">
                        Request #{requestNumberById.get(request.id) ?? 1}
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
                        onClick={() => requestReviewAction('reject')}
                        disabled={actionPending}
                        className="rounded-2xl border border-rose-200 px-5 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {actionPending ? 'Working...' : 'Decline'}
                      </button>
                      <button
                        type="button"
                        onClick={() => requestReviewAction('approve')}
                        disabled={actionPending}
                        className="btn-accent disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {actionPending ? 'Working...' : 'Approve'}
                      </button>
                    </div>
                  </div>
                ) : null}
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
