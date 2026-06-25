'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { SectionCard, StatCard } from '@/components/ui/workspace-primitives';
import { formatDisplayDate } from '@/shared/config/date-display';

type LeaveRequest = {
  id: string;
  employeeId: string;
  leaveType: string;
  startDateKey: string;
  endDateKey: string;
  halfDayPlacement: 'none' | 'start' | 'end';
  reason: string | null;
  status: 'pending' | 'approved' | 'declined' | 'cancelled';
  reviewReason: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  cancelSource?: 'employee' | 'manager' | 'hr_admin' | null;
  accounting: {
    totalDays: number;
    paidDays: number;
    lopDays: number;
    label: string;
  };
  approvals: {
    manager: {
      status: 'not_required' | 'waiting' | 'pending' | 'approved' | 'declined';
      label: string;
      required: boolean;
      reviewReason: string | null;
    };
    hr: {
      status: 'not_required' | 'waiting' | 'pending' | 'approved' | 'declined';
      label: string;
      required: boolean;
      reviewReason: string | null;
    };
  };
  employee: {
    id: string;
    displayName: string;
    email: string;
  } | null;
};

type FiltersState = {
  search: string;
  status: '' | LeaveRequest['status'];
  leaveType: string;
};

const DEFAULT_FILTERS: FiltersState = {
  search: '',
  status: '',
  leaveType: ''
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
    if (typeof data === 'object' && data !== null) {
      const maybeError = data as { error?: { message?: unknown } };
      if (typeof maybeError.error?.message === 'string') {
        throw new Error(maybeError.error.message);
      }
    }

    throw new Error('Request failed');
  }

  return data as T;
};

const getStatusClassName = (status: LeaveRequest['status']) =>
  status === 'approved'
    ? 'status-pill-success'
    : status === 'declined'
      ? 'status-pill-danger'
      : status === 'cancelled'
        ? 'status-pill-neutral'
        : 'status-pill-warning';

const getHalfDayPlacementLabel = (halfDayPlacement: LeaveRequest['halfDayPlacement']) =>
  halfDayPlacement === 'start'
    ? 'First day half-day'
    : halfDayPlacement === 'end'
      ? 'Last day half-day'
      : 'All full days';

const getApprovalStageClassName = (
  status: LeaveRequest['approvals']['manager']['status']
) =>
  status === 'approved'
    ? 'status-pill-success'
    : status === 'declined'
      ? 'status-pill-danger'
      : status === 'not_required'
        ? 'status-pill-neutral'
        : status === 'waiting'
          ? 'status-pill-brand'
          : 'status-pill-warning';

const toCsvValue = (value: string | null | undefined) =>
  `"${(value ?? '').replaceAll('"', '""')}"`;

type LeaveManagerProps = {
  initialLeaveRequests?: LeaveRequest[];
};

export function LeaveManager({ initialLeaveRequests }: LeaveManagerProps) {
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>(initialLeaveRequests ?? []);
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({});
  const [filters, setFilters] = useState<FiltersState>(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<FiltersState>(DEFAULT_FILTERS);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingActionIds, setLoadingActionIds] = useState<Set<string>>(new Set());
  const [cancelDrawerRequest, setCancelDrawerRequest] = useState<LeaveRequest | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelDrawerError, setCancelDrawerError] = useState<string | null>(null);

  const startAction = useCallback((actionId: string) => {
    setLoadingActionIds((current) => new Set(current).add(actionId));
  }, []);
  const finishAction = useCallback((actionId: string) => {
    setLoadingActionIds((current) => {
      const next = new Set(current);
      next.delete(actionId);
      return next;
    });
  }, []);
  const isActionLoading = (actionId: string) => loadingActionIds.has(actionId);

  const loadLeaveRequests = useCallback(
    async (actionId?: string) => {
      if (actionId) {
        startAction(actionId);
      }
      setError(null);
      try {
        const response = await requestJson<{ leaveRequests: LeaveRequest[] }>(
          '/api/tenant/leave-requests'
        );
        setLeaveRequests(response.leaveRequests);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Unable to load leave requests');
      } finally {
        if (actionId) {
          finishAction(actionId);
        }
      }
    },
    [finishAction, startAction]
  );

  useEffect(() => {
    if (initialLeaveRequests !== undefined) {
      return;
    }

    void loadLeaveRequests();
  }, [initialLeaveRequests, loadLeaveRequests]);

  const stats = useMemo(() => {
    const pendingCount = leaveRequests.filter((request) => request.status === 'pending').length;
    const approvedCount = leaveRequests.filter((request) => request.status === 'approved').length;
    const declinedCount = leaveRequests.filter((request) => request.status === 'declined').length;
    const cancelledCount = leaveRequests.filter((request) => request.status === 'cancelled').length;

    return {
      pendingCount,
      approvedCount,
      declinedCount,
      cancelledCount
    };
  }, [leaveRequests]);

  const leaveTypeOptions = useMemo(
    () =>
      Array.from(new Set(leaveRequests.map((request) => request.leaveType)))
        .filter(Boolean)
        .sort((left, right) => left.localeCompare(right)),
    [leaveRequests]
  );

  const filteredRequests = useMemo(() => {
    const search = appliedFilters.search.trim().toLowerCase();

    return leaveRequests.filter((request) => {
      const matchesSearch =
        !search ||
        request.employee?.displayName.toLowerCase().includes(search) ||
        request.employee?.email.toLowerCase().includes(search) ||
        request.leaveType.toLowerCase().includes(search) ||
        request.startDateKey.includes(search) ||
        request.endDateKey.includes(search);

      const matchesStatus =
        !appliedFilters.status || request.status === appliedFilters.status;
      const matchesLeaveType =
        !appliedFilters.leaveType || request.leaveType === appliedFilters.leaveType;

      return matchesSearch && matchesStatus && matchesLeaveType;
    });
  }, [appliedFilters, leaveRequests]);

  const reviewLeaveRequest = (request: LeaveRequest, action: 'approve' | 'decline') => {
    const requestId = request.id;
    const actionId = `${action}:${requestId}`;
    startAction(actionId);
    setStatusMessage(null);
    setError(null);

    void (async () => {
      try {
        await requestJson(`/api/tenant/leave-requests/${requestId}`, {
          method: 'PATCH',
          body: JSON.stringify({
            action,
            reviewReason: reviewNotes[requestId] || null
          })
        });

        setStatusMessage(
          action === 'approve'
            ? 'Leave request approved. ' +
              request.accounting.label +
              ' Paid ' +
              String(request.accounting.paidDays) +
              ' | LOP ' +
              String(request.accounting.lopDays) +
              '.'
            : 'Leave request declined.'
        );
        await loadLeaveRequests();
      } catch (reviewError) {
        setError(reviewError instanceof Error ? reviewError.message : 'Unable to review request');
      } finally {
        finishAction(actionId);
      }
    })();
  };

  const openCancelDrawer = (request: LeaveRequest) => {
    setCancelDrawerRequest(request);
    setCancelReason('');
    setCancelDrawerError(null);
    setStatusMessage(null);
    setError(null);
  };

  const closeCancelDrawer = () => {
    if (cancelDrawerRequest && isActionLoading(`cancel:${cancelDrawerRequest.id}`)) {
      return;
    }
    setCancelDrawerRequest(null);
    setCancelReason('');
    setCancelDrawerError(null);
  };

  const submitCancelLeaveRequest = () => {
    if (!cancelDrawerRequest) {
      return;
    }

    const trimmedReason = cancelReason.trim();
    if (!trimmedReason) {
      setCancelDrawerError('Cancellation reason is required for HR/Admin.');
      return;
    }

    const actionId = `cancel:${cancelDrawerRequest.id}`;
    startAction(actionId);
    setStatusMessage(null);
    setError(null);
    setCancelDrawerError(null);

    void (async () => {
      try {
        await requestJson(`/api/tenant/leave-requests/${cancelDrawerRequest.id}`, {
          method: 'DELETE',
          body: JSON.stringify({ reason: trimmedReason })
        });

        setStatusMessage('Leave request cancelled.');
        setCancelDrawerRequest(null);
        setCancelReason('');
        setCancelDrawerError(null);
        await loadLeaveRequests();
      } catch (cancelError) {
        const message =
          cancelError instanceof Error ? cancelError.message : 'Unable to cancel request';
        setCancelDrawerError(message);
        setError(message);
      } finally {
        finishAction(actionId);
      }
    })();
  };

  const downloadCsv = () => {
  const rows = [
      [
        'Employee',
        'Email',
        'Leave Type',
        'Start Date',
        'End Date',
        'Day Type',
        'Status',
        'Paid Days',
        'LOP Days',
        'Reason',
        'Review Note'
      ].join(','),
      ...filteredRequests.map((request) =>
        [
          toCsvValue(request.employee?.displayName),
          toCsvValue(request.employee?.email),
          toCsvValue(request.leaveType),
          toCsvValue(formatDisplayDate(request.startDateKey)),
          toCsvValue(formatDisplayDate(request.endDateKey)),
          toCsvValue(getHalfDayPlacementLabel(request.halfDayPlacement)),
          toCsvValue(request.status),
          toCsvValue(String(request.accounting.paidDays)),
          toCsvValue(String(request.accounting.lopDays)),
          toCsvValue(request.reason),
          toCsvValue(request.reviewReason)
        ].join(',')
      )
    ];

    const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'leave-requests.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-3">
        <StatCard
          label="Pending"
          value={stats.pendingCount}
          hint="Requests waiting for tenant-admin review."
          tone="warning"
        />
        <StatCard
          label="Approved"
          value={stats.approvedCount}
          hint="Requests already approved."
          tone="success"
        />
        <StatCard
          label="Declined"
          value={stats.declinedCount}
          hint="Requests declined and kept in history."
          tone="neutral"
        />
      </div>

      {statusMessage ? <p className="feedback-success">{statusMessage}</p> : null}
      {error ? <p className="feedback-error">{error}</p> : null}

      <SectionCard
        title="Leave"
        description="Review, filter, and act on employee leave requests from one workspace."
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={downloadCsv} className="btn-secondary">
              Export
            </button>
            <button
              type="button"
              onClick={() => {
                void loadLeaveRequests('refresh');
              }}
              disabled={isActionLoading('refresh')}
              className="btn-secondary"
            >
              {isActionLoading('refresh') ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="filter-bar">
            <input
              value={filters.search}
              onChange={(event) => {
                setFilters((current) => ({ ...current, search: event.target.value }));
              }}
              className="control-input"
              placeholder="Search employees, email, or leave type"
            />
            <select
              value={filters.status}
              onChange={(event) => {
                setFilters((current) => ({
                  ...current,
                  status: event.target.value as FiltersState['status']
                }));
              }}
              className="control-input"
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="declined">Declined</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <select
              value={filters.leaveType}
              onChange={(event) => {
                setFilters((current) => ({ ...current, leaveType: event.target.value }));
              }}
              className="control-input"
            >
              <option value="">All leave types</option>
              {leaveTypeOptions.map((leaveType) => (
                <option key={leaveType} value={leaveType}>
                  {leaveType}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setAppliedFilters(filters);
                setStatusMessage(null);
              }}
              className="btn-primary"
            >
              Apply filters
            </button>
            <button
              type="button"
              onClick={() => {
                setFilters(DEFAULT_FILTERS);
                setAppliedFilters(DEFAULT_FILTERS);
              }}
              className="btn-secondary"
            >
              Reset
            </button>
          </div>

          <div className="table-shell">
            <div className="table-grid-header lg:grid-cols-[1.2fr_0.8fr_0.75fr_0.75fr_0.8fr_0.8fr_0.7fr_1.2fr]">
              <span>Employee</span>
              <span>Leave type</span>
              <span>Start date</span>
              <span>End date</span>
              <span>Manager</span>
              <span>HR</span>
              <span>Status</span>
              <span>Action</span>
            </div>

            {filteredRequests.length === 0 ? (
              <div className="px-5 py-10 text-sm text-[color:var(--text-muted)]">
                No leave requests match your current filters.
              </div>
            ) : (
              filteredRequests.map((request) => (
                (() => {
                  const approveActionId = `approve:${request.id}`;
                  const declineActionId = `decline:${request.id}`;
                  const cancelActionId = `cancel:${request.id}`;
                  const rowBusy =
                    isActionLoading(approveActionId) ||
                    isActionLoading(declineActionId) ||
                    isActionLoading(cancelActionId);

                  return (
                    <div
                      key={request.id}
                      className="table-grid-row items-start lg:grid-cols-[1.2fr_0.8fr_0.75fr_0.75fr_0.8fr_0.8fr_0.7fr_1.2fr]"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">
                          {request.employee?.displayName ?? 'Employee'}
                        </p>
                        <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                          {request.employee?.email ?? 'No email'}
                        </p>
                        {request.reason ? (
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            Reason: {request.reason}
                          </p>
                        ) : null}
                        {request.reviewReason ? (
                          <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                            Review note: {request.reviewReason}
                          </p>
                        ) : null}
                        <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                          Policy result: {request.accounting.label}
                        </p>
                        <p className="text-sm text-[color:var(--text-muted)]">
                          Paid {request.accounting.paidDays} | LOP {request.accounting.lopDays}
                        </p>
                        <p className="mt-2 text-sm text-[color:var(--text-muted)]">
                          Day type: {getHalfDayPlacementLabel(request.halfDayPlacement)}
                        </p>
                      </div>

                      <p className="text-sm text-slate-700">{request.leaveType}</p>
                      <p className="text-sm text-slate-700">{request.startDateKey}</p>
                      <p className="text-sm text-slate-700">{request.endDateKey}</p>
                      <div className="space-y-2">
                        <span className={getApprovalStageClassName(request.approvals.manager.status)}>
                          {request.approvals.manager.label}
                        </span>
                        {request.approvals.manager.reviewReason ? (
                          <p className="text-xs text-[color:var(--text-muted)]">
                            {request.approvals.manager.reviewReason}
                          </p>
                        ) : null}
                      </div>
                      <div className="space-y-2">
                        <span className={getApprovalStageClassName(request.approvals.hr.status)}>
                          {request.approvals.hr.label}
                        </span>
                        {request.approvals.hr.reviewReason ? (
                          <p className="text-xs text-[color:var(--text-muted)]">
                            {request.approvals.hr.reviewReason}
                          </p>
                        ) : null}
                      </div>
                      <div>
                        <span className={getStatusClassName(request.status)}>{request.status}</span>
                      </div>

                      {request.approvals.hr.status === 'pending' ? (
                        <div className="w-full max-w-md space-y-3">
                          <input
                            value={reviewNotes[request.id] ?? ''}
                            onChange={(event) => {
                              setReviewNotes((current) => ({
                                ...current,
                                [request.id]: event.target.value
                              }));
                            }}
                            className="control-input"
                            placeholder="Optional review note"
                          />
                          <div className="flex flex-wrap gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                reviewLeaveRequest(request, 'approve');
                              }}
                              disabled={rowBusy}
                              className="btn-primary"
                            >
                              {isActionLoading(approveActionId) ? 'Approving...' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                reviewLeaveRequest(request, 'decline');
                              }}
                              disabled={rowBusy}
                              className="btn-accent"
                            >
                              {isActionLoading(declineActionId) ? 'Declining...' : 'Decline'}
                            </button>
                          </div>
                        </div>
                      ) : request.status === 'approved' || request.status === 'pending' ? (
                        <div className="w-full max-w-md space-y-3">
                          <button
                            type="button"
                            onClick={() => {
                              openCancelDrawer(request);
                            }}
                            disabled={rowBusy}
                            className="btn-secondary"
                          >
                            {isActionLoading(cancelActionId) ? 'Cancelling...' : 'Cancel leave'}
                          </button>
                        </div>
                      ) : (
                        <p className="text-sm text-[color:var(--text-muted)]">
                          {request.status === 'cancelled'
                            ? request.cancelSource === 'employee'
                              ? 'Cancelled by employee'
                              : request.cancelSource === 'manager'
                                ? 'Cancelled by manager'
                                : 'Cancelled by HR/Admin'
                            : request.approvals.hr.status === 'waiting'
                              ? 'Waiting for manager approval'
                              : request.reviewReason
                              ? 'Reviewed with a note'
                              : 'No action needed'}
                        </p>
                      )}
                    </div>
                  );
                })()
              ))
            )}
          </div>
        </div>
      </SectionCard>
      {cancelDrawerRequest ? (
        <>
          <button
            type="button"
            aria-label="Close cancellation drawer"
            className="app-drawer-backdrop"
            onClick={closeCancelDrawer}
          />
          <aside className="app-drawer-panel">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="section-label">Leave cancellation</p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
                  Cancel leave request
                </h2>
                <p className="mt-3 text-sm leading-7 text-[color:var(--text-muted)]">
                  Add a cancellation reason before submitting this action.
                </p>
              </div>
              <button
                type="button"
                onClick={closeCancelDrawer}
                disabled={isActionLoading(`cancel:${cancelDrawerRequest.id}`)}
                className="btn-secondary !px-4 !py-2"
              >
                Close
              </button>
            </div>

            <div className="mt-8 space-y-5">
              <div className="surface-muted rounded-2xl p-4">
                <p className="text-sm font-semibold text-slate-900">
                  {cancelDrawerRequest.employee?.displayName ?? 'Employee'}
                </p>
                <p className="mt-1 text-sm text-[color:var(--text-muted)]">
                  {cancelDrawerRequest.leaveType}: {cancelDrawerRequest.startDateKey} to{' '}
                  {cancelDrawerRequest.endDateKey}
                </p>
              </div>

              <label className="grid gap-2 text-sm text-[color:var(--text-muted)]">
                <span className="inline-flex items-center gap-1">
                  <span>Cancellation reason</span>
                  <span className="text-[color:var(--danger)]">*</span>
                </span>
                <textarea
                  value={cancelReason}
                  onChange={(event) => {
                    setCancelReason(event.target.value);
                  }}
                  rows={5}
                  className="control-input min-h-28"
                  placeholder="Add why this leave request is being cancelled"
                />
              </label>

              {cancelDrawerError ? (
                <p className="feedback-error" role="alert">
                  {cancelDrawerError}
                </p>
              ) : null}

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    submitCancelLeaveRequest();
                  }}
                  disabled={isActionLoading(`cancel:${cancelDrawerRequest.id}`)}
                  className="btn-accent"
                >
                  {isActionLoading(`cancel:${cancelDrawerRequest.id}`)
                    ? 'Cancelling...'
                    : 'Confirm cancel'}
                </button>
                <button
                  type="button"
                  onClick={closeCancelDrawer}
                  disabled={isActionLoading(`cancel:${cancelDrawerRequest.id}`)}
                  className="btn-secondary"
                >
                  Back
                </button>
              </div>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
