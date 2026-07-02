'use client';

import { useMemo, useState } from 'react';
import type { listReviewableAttendanceCorrectionRequests } from '@/modules/attendance';
import { useTenantDateTimeFormat } from '@/components/shared/use-tenant-date-time-format';
import {
  formatDisplayDate,
  formatDisplayDateTimeInTimeZone,
  type DateDisplaySettings
} from '@/shared/config/date-display';

type CorrectionRequest = Awaited<ReturnType<typeof listReviewableAttendanceCorrectionRequests>>[number];
type CorrectionStatus = CorrectionRequest['status'] | 'all';
type CorrectionSnapshot = NonNullable<CorrectionRequest['requestedSnapshot']>;

type AttendanceCorrectionReviewWorkspaceProps = {
  initialRequests: CorrectionRequest[];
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
  initialRequests,
  title,
  subtitle
}: AttendanceCorrectionReviewWorkspaceProps) {
  const { settings: tenantDateTimeSettings } = useTenantDateTimeFormat();
  const dateDisplaySettings: DateDisplaySettings = tenantDateTimeSettings;
  const formatDateTime = (value: string | null | undefined) =>
    value ? formatDisplayDateTimeInTimeZone(value, 'Asia/Calcutta', '--', dateDisplaySettings) : '--';
  const [requests, setRequests] = useState(initialRequests);
  const [status, setStatus] = useState<CorrectionStatus>('pending');
  const [selectedRequest, setSelectedRequest] = useState<CorrectionRequest | null>(null);
  const [rejectRemarks, setRejectRemarks] = useState('');
  const [actionPending, setActionPending] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      setRejectRemarks('');
      setStatusMessage(action === 'approve' ? 'Correction approved.' : 'Correction declined.');
    } catch (reviewError) {
      setError(reviewError instanceof Error ? reviewError.message : 'Unable to review request.');
    } finally {
      setActionPending(false);
    }
  };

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
          <div className="flex flex-wrap gap-2">
            {(['pending', 'approved', 'rejected', 'all'] as CorrectionStatus[]).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setStatus(item);
                }}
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

        <div className="mt-6 overflow-hidden rounded-[1.25rem] border border-[color:var(--border)] bg-white">
          <div className="grid grid-cols-[1fr_1fr_1fr_0.7fr_1fr_auto] gap-3 border-b border-[color:var(--border)] bg-[color:var(--surface-muted)] px-4 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--text-soft)]">
            <span>Employee ID</span>
            <span>Name</span>
            <span>Date</span>
            <span>Request</span>
            <span>Status</span>
            <span>Action</span>
          </div>
          {filteredRequests.length ? (
            filteredRequests.map((request) => (
              <div
                key={request.id}
                className="grid grid-cols-[1fr_1fr_1fr_0.7fr_1fr_auto] items-center gap-3 border-b border-[color:var(--border)] px-4 py-3 text-sm last:border-b-0"
              >
                <span className="font-semibold text-slate-900">
                  {request.employee.employeeCode ?? request.employee.id}
                </span>
                <span className="text-[color:var(--text-muted)]">{request.employee.displayName}</span>
                <span className="text-[color:var(--text-muted)]">
                  {formatDisplayDate(request.businessDateKey, '--', dateDisplaySettings)}
                </span>
                <span className="font-semibold text-slate-900">
                  #{requestNumberById.get(request.id) ?? 1}
                </span>
                <span>
                  <i
                    className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold uppercase tracking-[0.12em] not-italic ${statusClassName(
                      request.status
                    )}`}
                  >
                    {request.status}
                  </i>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRequest(request);
                    setRejectRemarks('');
                    setError(null);
                    setStatusMessage(null);
                  }}
                  className="rounded-full border border-[color:var(--border)] px-3 py-1 text-sm font-semibold text-[color:var(--brand-strong)] transition hover:bg-[color:var(--surface-muted)]"
                >
                  View
                </button>
              </div>
            ))
          ) : (
            <div className="px-4 py-8 text-center text-sm text-[color:var(--text-muted)]">
              No correction requests found.
            </div>
          )}
        </div>
      </section>

      {selectedRequest ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4">
          <div className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-[1.5rem] bg-white p-6 shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="section-label">Correction audit</p>
                <h2 className="mt-2 text-xl font-semibold text-slate-900">
                  {formatDisplayDate(selectedRequest.businessDateKey, '--', dateDisplaySettings)}
                </h2>
                <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                  {selectedRequest.employee.displayName} |{' '}
                  {selectedRequest.employee.employeeCode ?? selectedRequest.employee.id}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedRequest(null);
                }}
                className="rounded-full border border-[color:var(--border)] px-3 py-1 text-sm font-semibold text-slate-700 transition hover:bg-[color:var(--surface-muted)]"
              >
                Close
              </button>
            </div>

            <div className="mt-5 grid gap-5 lg:grid-cols-[21rem_minmax(0,1fr)]">
              <div className="space-y-3">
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

                {selectedRequest.status === 'pending' ? (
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
                        onClick={() => {
                          void runReviewAction('reject');
                        }}
                        disabled={actionPending}
                        className="rounded-2xl border border-rose-200 px-5 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {actionPending ? 'Working...' : 'Decline'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void runReviewAction('approve');
                        }}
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
      ) : null}
    </>
  );
}
